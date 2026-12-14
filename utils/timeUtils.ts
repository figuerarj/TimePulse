import { TimeEntry, AppSettings } from '../types';
import { getEntrySettings } from './companyUtils';

const parseToMinutes = (timeStr: string): number => {
  if (!timeStr) return 0;
  const cleanTime = timeStr.split(' ')[0];
  const [hours, minutes] = cleanTime.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

const minutesToHHMM = (totalMinutes: number): string => {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/**
 * Converte horas decimais para um formato amigável (ex: 0.3h -> 18min, 1.5h -> 1h 30m)
 */
export const formatDecimalToHuman = (hours: number): string => {
  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes === 0) return '0min';
  
  if (totalMinutes < 60) {
    return `${totalMinutes}min`;
  }
  
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

export const formatMoney = (value: number): string => {
  const safeValue = Number.isFinite(value) ? value : 0;
  const normalized = Math.abs(safeValue) < 0.005 ? 0 : safeValue;
  return normalized.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const formatHours = (hours: number): string => {
  const safeHours = Number.isFinite(hours) ? hours : 0;
  const normalized = Math.abs(safeHours) < 0.005 ? 0 : safeHours;
  return normalized.toFixed(2);
};

/**
 * Retorna os horários exatos de Início e Fim que o sistema considerou para o cálculo de pagamento.
 */
export const getRoundedTimeRange = (entry: TimeEntry, settings: AppSettings): { start: string, end: string } => {
  if (!entry.startTime || !entry.endTime) return { start: '', end: '' };
  const eff = getEntrySettings(entry, settings);
  
  const realIn = parseToMinutes(entry.startTime);
  const realOut = parseToMinutes(entry.endTime);
  const schedStart = parseToMinutes(entry.isCustomShift ? (entry.scheduledStartTime || eff.defaultStartTime) : eff.defaultStartTime);
  let schedEnd = parseToMinutes(entry.isCustomShift ? (entry.scheduledEndTime || eff.defaultEndTime) : eff.defaultEndTime);
  
  // Normalização para turnos noturnos
  let normalizedRealOut = realOut;
  if (normalizedRealOut < realIn) normalizedRealOut += 1440;

  let normalizedSchedEnd = schedEnd;
  if (normalizedSchedEnd < schedStart) normalizedSchedEnd += 1440;

  let calcIn = realIn;
  let calcOut = normalizedRealOut;

  if (eff.roundingEnabled) {
    /**
     * REGRA DE ENTRADA (MANDATÓRIA): calculationStart = max(realIn, scheduledIn)
     * Ignora completamente tempo antes do previsto.
     */
    calcIn = Math.max(realIn, schedStart);

    /**
     * ARREDONDAMENTO DE ENTRADA (APÓS REGRA ACIMA)
     * Se ainda estiver atrasado em relação ao previsto, verifica a margem.
     */
    if (calcIn > schedStart) {
      const delay = calcIn - schedStart;
      if (delay <= (eff.clockInRoundingMinutes || 0)) {
        calcIn = schedStart;
      }
    }

    /**
     * REGRA DE SAÍDA (ARREDONDAMENTO)
     */
    if (normalizedRealOut < normalizedSchedEnd) {
      // Saiu antes do previsto: se dentro da margem, abona (arredonda para o fim da escala)
      if (normalizedSchedEnd - normalizedRealOut <= (eff.clockOutRoundingMinutes || 0)) {
        calcOut = normalizedSchedEnd;
      }
    } else {
      // Saiu depois do previsto: se dentro da margem, arredonda para baixo (fim da escala)
      if (normalizedRealOut - normalizedSchedEnd <= (eff.clockOutRoundingMinutes || 0)) {
        calcOut = normalizedSchedEnd;
      }
    }
  }

  return {
    start: formatDisplayTime(minutesToHHMM(calcIn), settings.timeFormat),
    end: formatDisplayTime(minutesToHHMM(calcOut), settings.timeFormat)
  };
};

export interface EarningsBreakdown {
  regularHours: number;
  regularPay: number;
  overtimeHours: number;
  overtimePay: number;
  holidayWorkedHours: number;
  holidayWorkedPay: number;
  holidayPaidHours: number;
  holidayPaidPay: number;
  totalHours: number;
  totalPay: number;
}

const calculateWorkedClockHours = (entry: TimeEntry, settings: AppSettings, forWage: boolean = false): number => {
  if (entry.isHoliday && !entry.holidayWorked) {
    return 0;
  }

  if (!entry.startTime || !entry.endTime) {
    return 0;
  }

  const realIn = parseToMinutes(entry.startTime);
  const realOut = parseToMinutes(entry.endTime);

  let startTotal = realIn;
  let endTotal = realOut;
  if (endTotal < startTotal) endTotal += 1440;

  // For regular days with rounding enabled, we apply the shift-based rounding
  if (forWage && settings.roundingEnabled && !entry.isHoliday) {
    const schedStart = parseToMinutes(entry.isCustomShift ? (entry.scheduledStartTime || settings.defaultStartTime) : settings.defaultStartTime);
    let schedEnd = parseToMinutes(entry.isCustomShift ? (entry.scheduledEndTime || settings.defaultEndTime) : settings.defaultEndTime);
    if (schedEnd < schedStart) schedEnd += 1440;

    startTotal = Math.max(realIn, schedStart);

    if (startTotal > schedStart) {
      const delay = startTotal - schedStart;
      if (delay <= (settings.clockInRoundingMinutes || 0)) {
        startTotal = schedStart;
      }
    }

    if (endTotal < schedEnd) {
      if (schedEnd - endTotal <= (settings.clockOutRoundingMinutes || 0)) {
        endTotal = schedEnd;
      }
    } else {
      if (endTotal - schedEnd <= (settings.clockOutRoundingMinutes || 0)) {
        endTotal = schedEnd;
      }
    }
  }

  let totalMinutes = endTotal - startTotal;
  if (totalMinutes < 0) totalMinutes += 1440;

  const breakMinutes = entry.unpaidBreakMinutes !== undefined
    ? entry.unpaidBreakMinutes
    : (Number(settings.unpaidBreakMinutes) || 0);

  totalMinutes -= breakMinutes;
  return Math.max(0, totalMinutes / 60);
};

export const calculateActualClockHours = (entry: TimeEntry, settings: AppSettings): number => {
  const eff = getEntrySettings(entry, settings);
  return calculateWorkedClockHours(entry, eff, false);
};

export const calculateWorkHours = (entry: TimeEntry, settings: AppSettings, forWage: boolean = false): number => {
  const eff = getEntrySettings(entry, settings);
  const workedHours = calculateWorkedClockHours(entry, eff, forWage);
  const holidayBase = (entry.isHoliday && entry.holidayPay) ? (eff.holidayDefaultHours || 0) : 0;

  return workedHours + holidayBase;
};

export const calculateOvertimeMinutes = (entry: TimeEntry, settings: AppSettings): number => {
  const eff = getEntrySettings(entry, settings);
  if (!eff.otEnabled) return 0;
  if (entry.isHoliday) return 0;
  if (!entry.startTime || !entry.endTime) return 0;

  // OT calculation based on duration exceeding the scheduled shift
  const workedHours = calculateWorkedClockHours(entry, eff, true);

  const sStart = parseToMinutes(entry.isCustomShift ? (entry.scheduledStartTime || eff.defaultStartTime) : eff.defaultStartTime);
  let sEnd = parseToMinutes(entry.isCustomShift ? (entry.scheduledEndTime || eff.defaultEndTime) : eff.defaultEndTime);
  if (sEnd < sStart) sEnd += 1440;

  const breakMin = entry.unpaidBreakMinutes !== undefined ? entry.unpaidBreakMinutes : (eff.unpaidBreakMinutes || 0);
  const scheduledDuration = Math.max(0, (sEnd - sStart - breakMin) / 60);

  const diffMinutes = (workedHours - scheduledDuration) * 60;

  if (diffMinutes >= (eff.otThresholdMinutes || 0)) {
    return Math.max(0, diffMinutes);
  }

  return 0;
};

export const calculateEarningsBreakdown = (entry: TimeEntry, settings: AppSettings): EarningsBreakdown => {
  const eff = getEntrySettings(entry, settings);
  const baseRate = entry.hourlyRate ?? eff.hourlyRate;
  const holidayPaidHours = (entry.isHoliday && entry.holidayPay) ? (eff.holidayDefaultHours || 0) : 0;
  const holidayPaidPay = holidayPaidHours * baseRate;

  const workedHours = calculateWorkedClockHours(entry, eff, true);

  if (entry.isHoliday) {
    let holidayWorkedHours = 0;
    let holidayWorkedPay = 0;

    if (entry.holidayWorked && workedHours > 0) {
      holidayWorkedHours = workedHours;
      const first12Hours = Math.min(12, workedHours);
      const over12Hours = Math.max(0, workedHours - 12);
      const first12Rate = (eff.holidayWorkedRate || 0) > 0
        ? eff.holidayWorkedRate
        : baseRate * (eff.holidayRateMultiplier || 1);
      const over12Rate = baseRate * 2;
      holidayWorkedPay = (first12Hours * first12Rate) + (over12Hours * over12Rate);
    }

    return {
      regularHours: 0,
      regularPay: 0,
      overtimeHours: 0,
      overtimePay: 0,
      holidayWorkedHours,
      holidayWorkedPay,
      holidayPaidHours,
      holidayPaidPay,
      totalHours: holidayWorkedHours + holidayPaidHours,
      totalPay: holidayWorkedPay + holidayPaidPay,
    };
  }

  const otMinutes = calculateOvertimeMinutes(entry, eff);
  const overtimeHours = otMinutes / 60;
  const regularHours = Math.max(0, workedHours - overtimeHours);

  const regularPay = regularHours * baseRate;
  const overtimePay = overtimeHours * (baseRate * (eff.otRateMultiplier || 1.5));

  return {
    regularHours,
    regularPay,
    overtimeHours,
    overtimePay,
    holidayWorkedHours: 0,
    holidayWorkedPay: 0,
    holidayPaidHours: 0,
    holidayPaidPay: 0,
    totalHours: regularHours + overtimeHours,
    totalPay: regularPay + overtimePay,
  };
};

export const calculateEarnings = (entry: TimeEntry, settings: AppSettings): number => {
  return calculateEarningsBreakdown(entry, settings).totalPay;
};

export const formatDisplayTime = (timeStr: string, format: '24h' | '12h'): string => {
  if (!timeStr) return '';
  if (format === '24h') return timeStr;
  
  let [hours, minutes] = timeStr.split(':').map(Number);
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; 
  return `${hours}:${String(minutes).padStart(2, '0')} ${ampm}`;
};

export const formatDisplayDate = (dateStr: string, format: 'DD/MM/YYYY' | 'MM/DD/YYYY'): string => {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return format === 'DD/MM/YYYY' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
};

export const getSmartLunchTime = (startTime: string, endTime: string) => {
  if (!startTime || !endTime) return { lunchStart: '12:00', lunchEnd: '13:00' };
  
  const parse = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  
  let s = parse(startTime);
  let e = parse(endTime);
  if (e < s) e += 1440;
  
  const middle = Math.floor((s + e) / 2);
  const lStart = (middle - 30); 
  const lEnd = lStart + 60;
  
  const toStr = (m: number) => {
    const norm = ((m % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const min = norm % 60;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  };
  
  return {
    lunchStart: toStr(lStart),
    lunchEnd: toStr(lEnd)
  };
};

export const getLocalDateString = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};