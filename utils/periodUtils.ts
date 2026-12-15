import { AppSettings, Company, PayFrequency } from '../types';
import { getCompanyById, getDefaultCompany } from './companyUtils';

export type StatsPeriodType = 'day' | 'week' | 'biweekly' | 'month' | 'custom';

export const WEEK_START_DAY = 0; // 0 = Sunday
export const BIWEEKLY_ANCHOR_DATE = '2026-11-22';

const MS_PER_DAY = 86400000;

export interface PeriodRange {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
}

export interface CustomPeriodConfig {
  startStr: string;
  endStr: string;
  repeat: boolean;
}

export const isValidIsoDate = (value?: string): value is string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d;
};

export const parseLocalDate = (dateStr: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0);
};

export const toLocalDateString = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const addLocalDays = (date: Date, days: number): Date => {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0);
};

const getCalendarDayDiff = (from: Date, to: Date): number => {
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / MS_PER_DAY);
};

const toEndOfLocalDay = (date: Date): Date => {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
};

export const getBiweeklyAnchorDate = (
  settings: Pick<AppSettings, 'payFrequency' | 'payPeriodStartDate' | 'companies' | 'defaultCompanyId'>,
  companyId?: string
): string => {
  const source: Pick<AppSettings | Company, 'payFrequency' | 'payPeriodStartDate'> =
    Array.isArray(settings.companies) && settings.companies.length > 0
      ? (companyId && companyId !== 'all'
          ? getCompanyById(settings as AppSettings, companyId)
          : getDefaultCompany(settings as AppSettings))
      : settings;
  if (source.payFrequency === 'biweekly' && isValidIsoDate(source.payPeriodStartDate)) {
    return source.payPeriodStartDate;
  }
  return BIWEEKLY_ANCHOR_DATE;
};

const getCustomPeriodCycle = (
  base: Date,
  customConfig: CustomPeriodConfig
): { start: Date; endDay: Date } => {
  const anchor = parseLocalDate(customConfig.startStr);
  const configEnd = parseLocalDate(customConfig.endStr);
  const durationDays = Math.max(1, getCalendarDayDiff(anchor, configEnd) + 1);

  if (!customConfig.repeat) {
    return { start: anchor, endDay: configEnd };
  }

  const diffDays = getCalendarDayDiff(anchor, base);
  const cycleIndex = Math.floor(diffDays / durationDays);
  const start = addLocalDays(anchor, cycleIndex * durationDays);
  const endDay = addLocalDays(start, durationDays - 1);
  return { start, endDay };
};

export const getPeriodRange = (
  periodType: StatsPeriodType,
  pivotDate: Date,
  biweeklyAnchorDate: string = BIWEEKLY_ANCHOR_DATE,
  customConfig?: CustomPeriodConfig | null
): PeriodRange => {
  const base = new Date(pivotDate.getFullYear(), pivotDate.getMonth(), pivotDate.getDate(), 0, 0, 0, 0);
  let start: Date;
  let endDay: Date;

  switch (periodType) {
    case 'day': {
      start = base;
      endDay = base;
      break;
    }
    case 'week': {
      const diff = (base.getDay() - WEEK_START_DAY + 7) % 7;
      start = addLocalDays(base, -diff);
      endDay = addLocalDays(start, 6);
      break;
    }
    case 'biweekly': {
      const anchorStr = isValidIsoDate(biweeklyAnchorDate) ? biweeklyAnchorDate : BIWEEKLY_ANCHOR_DATE;
      const anchor = parseLocalDate(anchorStr);
      const diffDays = getCalendarDayDiff(anchor, base);
      const cycleIndex = Math.floor(diffDays / 14);
      start = addLocalDays(anchor, cycleIndex * 14);
      endDay = addLocalDays(start, 13);
      break;
    }
    case 'month': {
      start = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
      endDay = new Date(base.getFullYear(), base.getMonth() + 1, 0, 0, 0, 0, 0);
      break;
    }
    case 'custom': {
      if (customConfig && isValidIsoDate(customConfig.startStr) && isValidIsoDate(customConfig.endStr) && customConfig.endStr >= customConfig.startStr) {
        const cycle = getCustomPeriodCycle(base, customConfig);
        start = cycle.start;
        endDay = cycle.endDay;
      } else {
        const diff = (base.getDay() - WEEK_START_DAY + 7) % 7;
        start = addLocalDays(base, -diff);
        endDay = addLocalDays(start, 6);
      }
      break;
    }
  }

  const end = toEndOfLocalDay(endDay);
  return {
    start,
    end,
    startStr: toLocalDateString(start),
    endStr: toLocalDateString(endDay),
  };
};

export const navigatePeriod = (
  periodType: StatsPeriodType,
  pivotDate: Date,
  offset: number,
  customConfig?: CustomPeriodConfig | null
): Date => {
  switch (periodType) {
    case 'day':
      return addLocalDays(pivotDate, offset);
    case 'week':
      return addLocalDays(pivotDate, offset * 7);
    case 'biweekly':
      return addLocalDays(pivotDate, offset * 14);
    case 'month': {
      const targetYear = pivotDate.getFullYear();
      const targetMonth = pivotDate.getMonth() + offset;
      const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
      const clampedDay = Math.min(pivotDate.getDate(), lastDay);
      return new Date(targetYear, targetMonth, clampedDay, 0, 0, 0, 0);
    }
    case 'custom': {
      if (!customConfig || !customConfig.repeat) {
        return pivotDate;
      }
      const anchor = parseLocalDate(customConfig.startStr);
      const configEnd = parseLocalDate(customConfig.endStr);
      const durationDays = Math.max(1, getCalendarDayDiff(anchor, configEnd) + 1);
      return addLocalDays(pivotDate, offset * durationDays);
    }
  }
};

export const getDaysInPeriod = (range: PeriodRange): Date[] => {
  const days: Date[] = [];
  const totalDays = getCalendarDayDiff(range.start, range.end) + 1;
  for (let i = 0; i < totalDays; i++) {
    days.push(addLocalDays(range.start, i));
  }
  return days;
};

export interface CalendarCell {
  date: Date;
  dateStr: string;
  inPeriod: boolean;
}

export const getOrderedWeekdays = (daysShort: string[]): string[] => {
  return Array.from({ length: 7 }, (_, i) => daysShort[(WEEK_START_DAY + i) % 7]);
};

export const getCalendarWeeks = (
  periodType: Exclude<StatsPeriodType, 'day'>,
  range: PeriodRange
): CalendarCell[][] => {
  let gridStart = range.start;
  let gridEnd = parseLocalDate(range.endStr);

  if (periodType === 'month' || periodType === 'biweekly' || periodType === 'custom') {
    const leadingDays = (range.start.getDay() - WEEK_START_DAY + 7) % 7;
    gridStart = addLocalDays(range.start, -leadingDays);
    const trailingDays = (WEEK_START_DAY + 6 - gridEnd.getDay() + 7) % 7;
    gridEnd = addLocalDays(gridEnd, trailingDays);
  }

  const totalDays = getCalendarDayDiff(gridStart, gridEnd) + 1;
  const weeks: CalendarCell[][] = [];

  for (let i = 0; i < totalDays; i += 7) {
    const week: CalendarCell[] = [];
    for (let j = 0; j < 7; j++) {
      const date = addLocalDays(gridStart, i + j);
      const dateStr = toLocalDateString(date);
      week.push({
        date,
        dateStr,
        inPeriod: dateStr >= range.startStr && dateStr <= range.endStr,
      });
    }
    weeks.push(week);
  }

  return weeks;
};

export interface PayPeriodBounds {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
}

export const getPayPeriodForDate = (
  targetDate: Date,
  frequency: PayFrequency,
  anchorStartDate: Date,
  customOptions?: { customEndDate?: Date; customRepeat?: boolean }
): PayPeriodBounds | null => {
  const base = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
  let start: Date;
  let end: Date;

  switch (frequency) {
    case 'daily': {
      start = base;
      end = base;
      break;
    }
    case 'weekly': {
      const diffDays = getCalendarDayDiff(anchorStartDate, base);
      const cycleIndex = Math.floor(diffDays / 7);
      start = addLocalDays(anchorStartDate, cycleIndex * 7);
      end = addLocalDays(start, 6);
      break;
    }
    case 'biweekly': {
      const diffDays = getCalendarDayDiff(anchorStartDate, base);
      const cycleIndex = Math.floor(diffDays / 14);
      start = addLocalDays(anchorStartDate, cycleIndex * 14);
      end = addLocalDays(start, 13);
      break;
    }
    case 'semimonthly': {
      const year = base.getFullYear();
      const month = base.getMonth();
      if (base.getDate() <= 15) {
        start = new Date(year, month, 1, 0, 0, 0, 0);
        end = new Date(year, month, 15, 0, 0, 0, 0);
      } else {
        start = new Date(year, month, 16, 0, 0, 0, 0);
        end = new Date(year, month + 1, 0, 0, 0, 0, 0);
      }
      break;
    }
    case 'monthly': {
      start = new Date(base.getFullYear(), base.getMonth(), 1, 0, 0, 0, 0);
      end = new Date(base.getFullYear(), base.getMonth() + 1, 0, 0, 0, 0, 0);
      break;
    }
    case 'custom': {
      const customEnd = customOptions?.customEndDate;
      if (!customEnd) return null;
      const durationDays = getCalendarDayDiff(anchorStartDate, customEnd) + 1;
      if (durationDays <= 0) return null;
      if (!customOptions?.customRepeat) {
        const diffFromStart = getCalendarDayDiff(anchorStartDate, base);
        if (diffFromStart < 0 || diffFromStart >= durationDays) {
          return null;
        }
        start = anchorStartDate;
        end = customEnd;
      } else {
        const diffDays = getCalendarDayDiff(anchorStartDate, base);
        const cycleIndex = Math.floor(diffDays / durationDays);
        start = addLocalDays(anchorStartDate, cycleIndex * durationDays);
        end = addLocalDays(start, durationDays - 1);
      }
      break;
    }
  }

  return {
    start,
    end,
    startStr: toLocalDateString(start),
    endStr: toLocalDateString(end),
  };
};

export interface PayScheduleSummary {
  frequency: PayFrequency;
  anchorDate: Date;
  refPeriod: PayPeriodBounds;
  refPayDate: Date;
  offsetDays: number;
  customDurationDays?: number;
  customRepeat?: boolean;
  customEndDate?: Date;
}

export const getPayScheduleSummary = (
  settings: Pick<
    AppSettings,
    | 'payFrequency'
    | 'payPeriodStartDate'
    | 'payPeriodPayDate'
    | 'payDailyOffsetDays'
    | 'payCustomEndDate'
    | 'payCustomRepeat'
    | 'companies'
    | 'defaultCompanyId'
  >,
  company?: Pick<
    Company,
    | 'payFrequency'
    | 'payPeriodStartDate'
    | 'payPeriodPayDate'
    | 'payDailyOffsetDays'
    | 'payCustomEndDate'
    | 'payCustomRepeat'
  >
): PayScheduleSummary | null => {
  const source: Pick<
    AppSettings | Company,
    | 'payFrequency'
    | 'payPeriodStartDate'
    | 'payPeriodPayDate'
    | 'payDailyOffsetDays'
    | 'payCustomEndDate'
    | 'payCustomRepeat'
  > = company
    ? company
    : Array.isArray(settings.companies) && settings.companies.length > 0
      ? getDefaultCompany(settings as AppSettings)
      : settings;
  const frequency = source.payFrequency;
  if (!frequency) return null;

  if (frequency === 'daily') {
    if (
      source.payDailyOffsetDays === undefined ||
      source.payDailyOffsetDays === null ||
      !Number.isFinite(Number(source.payDailyOffsetDays)) ||
      Number(source.payDailyOffsetDays) < 0
    ) {
      return null;
    }
    const offsetDays = Math.max(0, Math.floor(Number(source.payDailyOffsetDays)));
    const today = new Date();
    const anchorDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
    const refPeriod = getPayPeriodForDate(anchorDate, 'daily', anchorDate)!;
    const refPayDate = addLocalDays(refPeriod.end, offsetDays);
    return {
      frequency: 'daily',
      anchorDate,
      refPeriod,
      refPayDate,
      offsetDays,
    };
  }

  if (frequency === 'custom') {
    if (
      !isValidIsoDate(source.payPeriodStartDate) ||
      !isValidIsoDate(source.payCustomEndDate) ||
      !isValidIsoDate(source.payPeriodPayDate) ||
      source.payCustomEndDate < source.payPeriodStartDate
    ) {
      return null;
    }
    const anchorDate = parseLocalDate(source.payPeriodStartDate);
    const customEndDate = parseLocalDate(source.payCustomEndDate);
    const refPayDate = parseLocalDate(source.payPeriodPayDate);
    const customRepeat = Boolean(source.payCustomRepeat);
    const customDurationDays = getCalendarDayDiff(anchorDate, customEndDate) + 1;
    const refPeriod: PayPeriodBounds = {
      start: anchorDate,
      end: customEndDate,
      startStr: source.payPeriodStartDate,
      endStr: source.payCustomEndDate,
    };
    const offsetDays = getCalendarDayDiff(customEndDate, refPayDate);
    return {
      frequency: 'custom',
      anchorDate,
      refPeriod,
      refPayDate,
      offsetDays,
      customDurationDays,
      customRepeat,
      customEndDate,
    };
  }

  if (!isValidIsoDate(source.payPeriodStartDate) || !isValidIsoDate(source.payPeriodPayDate)) {
    return null;
  }

  const anchorDate = parseLocalDate(source.payPeriodStartDate);
  const refPayDate = parseLocalDate(source.payPeriodPayDate);
  const refPeriod = getPayPeriodForDate(anchorDate, frequency, anchorDate);
  if (!refPeriod) return null;
  const offsetDays = getCalendarDayDiff(refPeriod.end, refPayDate);

  return {
    frequency,
    anchorDate,
    refPeriod,
    refPayDate,
    offsetDays,
  };
};

export const getWeekPayDates = (
  weekStart: Date,
  settings: Pick<
    AppSettings,
    | 'payFrequency'
    | 'payPeriodStartDate'
    | 'payPeriodPayDate'
    | 'payDailyOffsetDays'
    | 'payCustomEndDate'
    | 'payCustomRepeat'
    | 'companies'
    | 'defaultCompanyId'
  >,
  company?: Pick<
    Company,
    | 'payFrequency'
    | 'payPeriodStartDate'
    | 'payPeriodPayDate'
    | 'payDailyOffsetDays'
    | 'payCustomEndDate'
    | 'payCustomRepeat'
  >,
  workedDateStrs?: string[]
): Date[] => {
  const schedule = getPayScheduleSummary(settings, company);
  if (!schedule) return [];

  if (schedule.frequency === 'daily') {
    if (!workedDateStrs || workedDateStrs.length === 0) {
      return [];
    }
    const weekStartStr = toLocalDateString(weekStart);
    const weekEndStr = toLocalDateString(addLocalDays(weekStart, 6));
    const sortedDates = Array.from(
      new Set(
        workedDateStrs.filter(
          (dateStr) => isValidIsoDate(dateStr) && dateStr >= weekStartStr && dateStr <= weekEndStr
        )
      )
    ).sort();

    const seenPayDateStrs = new Set<string>();
    const payDates: Date[] = [];
    for (const dateStr of sortedDates) {
      const payDate = addLocalDays(parseLocalDate(dateStr), schedule.offsetDays);
      const payDateStr = toLocalDateString(payDate);
      if (!seenPayDateStrs.has(payDateStr)) {
        seenPayDateStrs.add(payDateStr);
        payDates.push(payDate);
      }
    }
    return payDates;
  }

  if (schedule.frequency === 'custom' && !schedule.customRepeat && workedDateStrs && workedDateStrs.length > 0) {
    const hasWorkedDayInPeriod = workedDateStrs.some(
      (dateStr) =>
        isValidIsoDate(dateStr) &&
        dateStr >= schedule.refPeriod.startStr &&
        dateStr <= schedule.refPeriod.endStr
    );
    return hasWorkedDayInPeriod ? [schedule.refPayDate] : [];
  }

  const seenPeriodStarts = new Set<string>();
  const seenPayDateStrs = new Set<string>();
  const payDates: Date[] = [];

  for (let i = 0; i < 7; i++) {
    const day = addLocalDays(weekStart, i);
    const period = getPayPeriodForDate(day, schedule.frequency, schedule.anchorDate, {
      customEndDate: schedule.customEndDate,
      customRepeat: schedule.customRepeat,
    });
    if (!period) continue;

    if (!seenPeriodStarts.has(period.startStr)) {
      seenPeriodStarts.add(period.startStr);
      const payDate = addLocalDays(period.end, schedule.offsetDays);
      const payDateStr = toLocalDateString(payDate);
      if (!seenPayDateStrs.has(payDateStr)) {
        seenPayDateStrs.add(payDateStr);
        payDates.push(payDate);
      }
    }
  }

  return payDates;
};

export const formatHoursBreakdownLine = (
  prefix: string,
  regularHours: number,
  overtimeHours: number,
  holidayHours: number,
  otLabel: string,
  holidayLabel: string,
  formatHoursFn: (h: number) => string
): string => {
  const parts: string[] = [];
  if (regularHours > 0) parts.push(`${formatHoursFn(regularHours)}h`);
  if (overtimeHours > 0) parts.push(`${formatHoursFn(overtimeHours)}h ${otLabel}`);
  if (holidayHours > 0) parts.push(`${formatHoursFn(holidayHours)}h ${holidayLabel}`);

  const total = regularHours + overtimeHours + holidayHours;
  if (parts.length === 0) {
    return `${prefix}: ${formatHoursFn(0)}h`;
  }
  if (parts.length === 1) {
    return `${prefix}: ${parts[0]}`;
  }
  return `${prefix}: ${parts.join(' + ')} = ${formatHoursFn(total)}h`;
};
