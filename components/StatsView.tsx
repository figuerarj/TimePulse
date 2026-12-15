import React, { useState, useRef, useEffect } from 'react';
import { TimeEntry, AppSettings } from '../types';
import {
  calculateActualClockHours,
  calculateEarningsBreakdown,
  formatDecimalToHuman,
  formatDisplayDate,
  formatDisplayTime,
  formatHours,
  formatMoney,
  getRoundedTimeRange,
} from '../utils/timeUtils';
import { getCompanies, getCompanyById, getDefaultCompany, getEntrySettings } from '../utils/companyUtils';
import {
  CustomPeriodConfig,
  StatsPeriodType,
  getBiweeklyAnchorDate,
  getCalendarWeeks,
  getOrderedWeekdays,
  getPeriodRange,
  isValidIsoDate,
  navigatePeriod,
  parseLocalDate,
} from '../utils/periodUtils';
import { translations } from '../utils/translations';
import {
  Zap,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Clock,
  Calendar,
  Umbrella,
  Briefcase,
  Target,
  Copy,
  Check,
  FileSpreadsheet,
  X,
  Building2,
} from 'lucide-react';
import CalendarDayModal from './CalendarDayModal';

interface StatsViewProps {
  entries: TimeEntry[];
  settings: AppSettings;
  onEdit?: (entry: TimeEntry) => void;
  onDelete?: (id: string) => void;
  onAddForDate?: (dateStr: string) => void;
}

interface DaySummary {
  regularHours: number;
  overtimeHours: number;
  holidayWorkedHours: number;
  holidayPaidHours: number;
  hasEntry: boolean;
  hasHoliday: boolean;
  displayHours: number;
}

interface SummaryRow {
  key: string;
  label: string;
  hours: number;
  rate: number | null;
  pay: number;
}

const formatPlainDecimal = (value: number): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const normalized = Math.abs(safe) < 0.005 ? 0 : safe;
  return normalized.toFixed(2);
};

const resolveUniformRate = (rates: number[]): number | null => {
  if (rates.length === 0) return null;
  const firstRounded = Math.round(rates[0] * 10000);
  for (let i = 1; i < rates.length; i++) {
    if (Math.round(rates[i] * 10000) !== firstRounded) {
      return null;
    }
  }
  return rates[0];
};

const formatHoursBreakdownLine = (
  prefix: string,
  regularHours: number,
  overtimeHours: number,
  holidayHours: number,
  otLabel: string,
  holidayLabel: string
): string => {
  const parts: string[] = [];
  if (regularHours > 0) parts.push(`${formatHours(regularHours)}h`);
  if (overtimeHours > 0) parts.push(`${formatHours(overtimeHours)}h ${otLabel}`);
  if (holidayHours > 0) parts.push(`${formatHours(holidayHours)}h ${holidayLabel}`);

  const total = regularHours + overtimeHours + holidayHours;
  if (parts.length === 0) {
    return `${prefix}: ${formatHours(0)}h`;
  }
  if (parts.length === 1) {
    return `${prefix}: ${parts[0]}`;
  }
  return `${prefix}: ${parts.join(' + ')} = ${formatHours(total)}h`;
};

const StatsView: React.FC<StatsViewProps> = ({ entries, settings, onEdit, onDelete, onAddForDate }) => {
  const t = translations[settings.language] || translations.en;
  const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
  const displayCurrency = (settings.currency || '').toUpperCase();

  const companies = React.useMemo(() => getCompanies(settings), [settings]);
  const hasMultipleCompanies = companies.length > 1;

  const [periodType, setPeriodType] = useState<StatsPeriodType>('week');
  const [pivotDate, setPivotDate] = useState<Date>(() => new Date());
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const manualTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const effectiveCompanyFilter = React.useMemo(() => {
    if (!hasMultipleCompanies) return 'all';
    if (selectedCompanyId !== 'all' && companies.some((c) => c.id === selectedCompanyId)) {
      return selectedCompanyId;
    }
    return 'all';
  }, [hasMultipleCompanies, selectedCompanyId, companies]);

  const activeCompany = React.useMemo(
    () =>
      effectiveCompanyFilter !== 'all'
        ? getCompanyById(settings, effectiveCompanyFilter)
        : getDefaultCompany(settings),
    [settings, effectiveCompanyFilter]
  );

  const customPeriodConfig: CustomPeriodConfig | null = React.useMemo(() => {
    if (activeCompany.payFrequency !== 'custom') return null;
    if (!isValidIsoDate(activeCompany.payPeriodStartDate) || !isValidIsoDate(activeCompany.payCustomEndDate)) {
      return null;
    }
    if (activeCompany.payCustomEndDate < activeCompany.payPeriodStartDate) {
      return null;
    }
    return {
      startStr: activeCompany.payPeriodStartDate,
      endStr: activeCompany.payCustomEndDate,
      repeat: Boolean(activeCompany.payCustomRepeat),
    };
  }, [activeCompany]);

  const effectivePeriodType: StatsPeriodType =
    periodType === 'custom' && !customPeriodConfig ? 'week' : periodType;

  useEffect(() => {
    if (manualCopyText !== null && manualTextareaRef.current) {
      manualTextareaRef.current.focus();
      manualTextareaRef.current.select();
    }
  }, [manualCopyText]);

  const biweeklyAnchorDate = React.useMemo(
    () => getBiweeklyAnchorDate(settings, effectiveCompanyFilter),
    [settings, effectiveCompanyFilter]
  );

  const currentRange = React.useMemo(
    () => getPeriodRange(effectivePeriodType, pivotDate, biweeklyAnchorDate, customPeriodConfig),
    [effectivePeriodType, pivotDate, biweeklyAnchorDate, customPeriodConfig]
  );

  useEffect(() => {
    setManualCopyText(null);
    setCopied(false);
    setSelectedDateStr(null);
  }, [effectivePeriodType, currentRange.startStr, currentRange.endStr, effectiveCompanyFilter]);

  const canNavigatePeriod = !(
    effectivePeriodType === 'custom' &&
    customPeriodConfig &&
    !customPeriodConfig.repeat
  );

  const handleNavigate = (offset: number) => {
    if (!canNavigatePeriod) return;
    setPivotDate((prev) => navigatePeriod(effectivePeriodType, prev, offset, customPeriodConfig));
  };

  const resetToToday = () => setPivotDate(new Date());

  const companyFilteredEntries = React.useMemo(() => {
    if (effectiveCompanyFilter === 'all') return entries;
    return entries.filter((e) => getCompanyById(settings, e.companyId).id === effectiveCompanyFilter);
  }, [entries, settings, effectiveCompanyFilter]);

  const stats = React.useMemo(() => {
    const periodEntries = companyFilteredEntries
      .filter((e) => e.date >= currentRange.startStr && e.date <= currentRange.endStr)
      .sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        return (b.startTime || '').localeCompare(a.startTime || '');
      });

    let totalEarnings = 0;
    let workedHours = 0;
    let regularHours = 0;
    let regularPay = 0;
    let overtimeHours = 0;
    let overtimePay = 0;
    let holidayWorkedHours = 0;
    let holidayWorkedPay = 0;
    let holidayPaidHours = 0;
    let holidayPaidPay = 0;
    let totalGrossHours = 0;

    const regularRates: number[] = [];
    const overtimeRates: number[] = [];
    const holidayWorkedRates: number[] = [];
    const holidayPaidRates: number[] = [];

    const workedDates = new Set<string>();
    const dayMap: Record<string, DaySummary> = {};
    const companyAccumMap = new Map<
      string,
      { hours: number; pay: number; workedDates: Set<string> }
    >();

    periodEntries.forEach((entry) => {
      const eff = getEntrySettings(entry, settings);
      const entryCompany = getCompanyById(settings, entry.companyId);
      const b = calculateEarningsBreakdown(entry, eff);
      const baseRate = entry.hourlyRate ?? eff.hourlyRate;
      const entryWorked = b.regularHours + b.overtimeHours + b.holidayWorkedHours;

      totalEarnings += b.totalPay;
      workedHours += entryWorked;
      regularHours += b.regularHours;
      regularPay += b.regularPay;
      overtimeHours += b.overtimeHours;
      overtimePay += b.overtimePay;
      holidayWorkedHours += b.holidayWorkedHours;
      holidayWorkedPay += b.holidayWorkedPay;
      holidayPaidHours += b.holidayPaidHours;
      holidayPaidPay += b.holidayPaidPay;
      totalGrossHours += b.totalHours;

      if (hasMultipleCompanies && effectiveCompanyFilter === 'all') {
        const existing = companyAccumMap.get(entryCompany.id) || {
          hours: 0,
          pay: 0,
          workedDates: new Set<string>(),
        };
        existing.hours += b.totalHours;
        existing.pay += b.totalPay;
        if (entryWorked > 0) {
          existing.workedDates.add(entry.date);
        }
        companyAccumMap.set(entryCompany.id, existing);
      }

      if (b.regularHours > 0) {
        regularRates.push(baseRate);
      }
      if (b.overtimeHours > 0) {
        overtimeRates.push(baseRate * (eff.otRateMultiplier || 1.5));
      }
      if (b.holidayWorkedHours > 0) {
        const first12Rate = (eff.holidayWorkedRate || 0) > 0
          ? eff.holidayWorkedRate
          : baseRate * (eff.holidayRateMultiplier || 1);
        holidayWorkedRates.push(first12Rate);
        if (b.holidayWorkedHours > 12) {
          holidayWorkedRates.push(baseRate * 2);
        }
      }
      if (b.holidayPaidHours > 0) {
        holidayPaidRates.push(baseRate);
      }

      if (entryWorked > 0) {
        workedDates.add(entry.date);
      }

      if (!dayMap[entry.date]) {
        dayMap[entry.date] = {
          regularHours: 0,
          overtimeHours: 0,
          holidayWorkedHours: 0,
          holidayPaidHours: 0,
          hasEntry: false,
          hasHoliday: false,
          displayHours: 0,
        };
      }
      const d = dayMap[entry.date];
      d.hasEntry = true;
      if (entry.isHoliday) d.hasHoliday = true;
      d.regularHours += b.regularHours;
      d.overtimeHours += b.overtimeHours;
      d.holidayWorkedHours += b.holidayWorkedHours;
      d.holidayPaidHours += b.holidayPaidHours;
    });

    Object.values(dayMap).forEach((d) => {
      if (d.hasHoliday) {
        d.displayHours = d.holidayWorkedHours > 0
          ? d.holidayWorkedHours + d.regularHours + d.overtimeHours
          : d.holidayPaidHours + d.regularHours + d.overtimeHours;
      } else {
        d.displayHours = d.regularHours + d.overtimeHours;
      }
    });

    const calendarWeeks =
      effectivePeriodType === 'day'
        ? []
        : getCalendarWeeks(effectivePeriodType, currentRange).map((weekCells) => {
            let wRegular = 0;
            let wOvertime = 0;
            let wHoliday = 0;
            const cells = weekCells.map((cell) => {
              const info = dayMap[cell.dateStr];
              if (cell.inPeriod && info) {
                wRegular += info.regularHours;
                wOvertime += info.overtimeHours;
                wHoliday += info.holidayWorkedHours + info.holidayPaidHours;
              }
              return {
                ...cell,
                info,
              };
            });
            return {
              cells,
              regularHours: wRegular,
              overtimeHours: wOvertime,
              holidayHours: wHoliday,
              totalHours: wRegular + wOvertime + wHoliday,
            };
          });

    const summaryRows: SummaryRow[] = [
      {
        key: 'regular',
        label: t.regular,
        hours: regularHours,
        rate: resolveUniformRate(regularRates),
        pay: regularPay,
      },
      {
        key: 'overtime',
        label: t.overtime,
        hours: overtimeHours,
        rate: resolveUniformRate(overtimeRates),
        pay: overtimePay,
      },
      {
        key: 'holidayWorked',
        label: t.holidayWorked,
        hours: holidayWorkedHours,
        rate: resolveUniformRate(holidayWorkedRates),
        pay: holidayWorkedPay,
      },
      {
        key: 'holidayPaid',
        label: t.holidayPaidLabel,
        hours: holidayPaidHours,
        rate: resolveUniformRate(holidayPaidRates),
        pay: holidayPaidPay,
      },
    ].filter((row) => row.hours > 0 || row.pay > 0);

    const companyBreakdown =
      hasMultipleCompanies && effectiveCompanyFilter === 'all'
        ? companies
            .filter((c) => companyAccumMap.has(c.id))
            .map((c) => {
              const acc = companyAccumMap.get(c.id)!;
              return {
                company: c,
                hours: acc.hours,
                pay: acc.pay,
                workedDays: acc.workedDates.size,
              };
            })
        : [];

    return {
      periodEntries,
      totalEarnings,
      workedHours,
      regularHours,
      overtimeHours,
      holidayWorkedHours,
      holidayPaidHours,
      totalGrossHours,
      workedDays: workedDates.size,
      calendarWeeks,
      summaryRows,
      companyBreakdown,
    };
  }, [companyFilteredEntries, settings, companies, hasMultipleCompanies, effectiveCompanyFilter, currentRange, effectivePeriodType, t]);

  const orderedWeekdays = React.useMemo(
    () => getOrderedWeekdays(t.daysShort),
    [t.daysShort]
  );

  const formatShortDay = (date: Date) => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    return settings.dateFormat === 'DD/MM/YYYY' ? `${dd}/${mm}` : `${mm}/${dd}`;
  };

  const periodSubtitle = React.useMemo(() => {
    switch (effectivePeriodType) {
      case 'day':
        return t.periodDay;
      case 'week':
        return t.weekStart;
      case 'biweekly':
        return t.periodBiweekly;
      case 'month':
        return t.periodMonth;
      case 'custom':
        return t.periodCustom;
    }
  }, [effectivePeriodType, t]);

  const rangeDisplay = React.useMemo(() => {
    if (effectivePeriodType === 'day') {
      const weekday = currentRange.start.toLocaleDateString(locale, { weekday: 'short' });
      return `${weekday}, ${formatDisplayDate(currentRange.startStr, settings.dateFormat)}`;
    }
    if (effectivePeriodType === 'month') {
      return currentRange.start.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    }
    if (currentRange.start.getFullYear() !== currentRange.end.getFullYear()) {
      return `${formatDisplayDate(currentRange.startStr, settings.dateFormat)} - ${formatDisplayDate(currentRange.endStr, settings.dateFormat)}`;
    }
    return `${formatShortDay(currentRange.start)} - ${formatShortDay(currentRange.end)}`;
  }, [effectivePeriodType, currentRange, locale, settings.dateFormat]);

  const buildCopyText = (): string => {
    const startFormatted = formatDisplayDate(currentRange.startStr, settings.dateFormat);
    const endFormatted = formatDisplayDate(currentRange.endStr, settings.dateFormat);

    const lines: string[] = [];
    lines.push(`${t.periodLabel}\t${startFormatted}\t${endFormatted}`);
    lines.push([t.summaryItem, t.summaryHours, t.summaryRate, t.summaryAmount].join('\t'));

    stats.summaryRows.forEach((row) => {
      lines.push(
        [
          row.label,
          formatPlainDecimal(row.hours),
          row.rate !== null ? formatPlainDecimal(row.rate) : '—',
          formatPlainDecimal(row.pay),
        ].join('\t')
      );
    });

    lines.push(
      [
        t.grossTotal,
        formatPlainDecimal(stats.totalGrossHours),
        '—',
        formatPlainDecimal(stats.totalEarnings),
      ].join('\t')
    );

    lines.push('');

    lines.push(
      (hasMultipleCompanies
        ? [
            t.date,
            t.company,
            t.csvStart,
            t.csvEnd,
            t.csvBreak,
            t.regular,
            t.overtime,
            t.holidayWorked,
            `${t.holidayPaidLabel} (${t.summaryHours})`,
            t.summaryAmount,
          ]
        : [
            t.date,
            t.csvStart,
            t.csvEnd,
            t.csvBreak,
            t.regular,
            t.overtime,
            t.holidayWorked,
            `${t.holidayPaidLabel} (${t.summaryHours})`,
            t.summaryAmount,
          ]
      ).join('\t')
    );

    const chronological = [...stats.periodEntries].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });

    chronological.forEach((entry) => {
      const eff = getEntrySettings(entry, settings);
      const entryCompany = getCompanyById(settings, entry.companyId);
      const b = calculateEarningsBreakdown(entry, eff);
      const isUnworkedHoliday = entry.isHoliday && !entry.holidayWorked;
      const breakMinutes = isUnworkedHoliday
        ? 0
        : entry.unpaidBreakMinutes !== undefined
          ? entry.unpaidBreakMinutes
          : (Number(eff.unpaidBreakMinutes) || 0);

      const cols = hasMultipleCompanies
        ? [
            formatDisplayDate(entry.date, settings.dateFormat),
            entryCompany.name,
            isUnworkedHoliday ? '—' : formatDisplayTime(entry.startTime, settings.timeFormat),
            isUnworkedHoliday ? '—' : formatDisplayTime(entry.endTime, settings.timeFormat),
            String(breakMinutes),
            formatPlainDecimal(b.regularHours),
            formatPlainDecimal(b.overtimeHours),
            formatPlainDecimal(b.holidayWorkedHours),
            formatPlainDecimal(b.holidayPaidHours),
            formatPlainDecimal(b.totalPay),
          ]
        : [
            formatDisplayDate(entry.date, settings.dateFormat),
            isUnworkedHoliday ? '—' : formatDisplayTime(entry.startTime, settings.timeFormat),
            isUnworkedHoliday ? '—' : formatDisplayTime(entry.endTime, settings.timeFormat),
            String(breakMinutes),
            formatPlainDecimal(b.regularHours),
            formatPlainDecimal(b.overtimeHours),
            formatPlainDecimal(b.holidayWorkedHours),
            formatPlainDecimal(b.holidayPaidHours),
            formatPlainDecimal(b.totalPay),
          ];

      lines.push(cols.join('\t'));
    });

    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    const text = buildCopyText();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setManualCopyText(null);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
        return;
      }
      throw new Error('Clipboard unavailable');
    } catch {
      setManualCopyText(text);
    }
  };

  const periodOptions: { id: StatsPeriodType; label: string }[] = customPeriodConfig
    ? [
        { id: 'day', label: t.periodDay },
        { id: 'week', label: t.periodWeek },
        { id: 'biweekly', label: t.periodBiweekly },
        { id: 'month', label: t.periodMonth },
        { id: 'custom', label: t.periodCustom },
      ]
    : [
        { id: 'day', label: t.periodDay },
        { id: 'week', label: t.periodWeek },
        { id: 'biweekly', label: t.periodBiweekly },
        { id: 'month', label: t.periodMonth },
      ];

  const periodTotalLine = formatHoursBreakdownLine(
    'Total',
    stats.regularHours,
    stats.overtimeHours,
    stats.holidayWorkedHours + stats.holidayPaidHours,
    t.otShort,
    t.holiday
  );

  return (
    <div className="p-6 space-y-6 pb-32">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t.analytics}</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm italic">{t.trackingTrends}</p>
        </div>
        <button
          onClick={resetToToday}
          title={t.backToToday}
          aria-label={t.backToToday}
          className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-500 active:scale-90 transition-all"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
      </div>

      <div
        className={`bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm ${
          customPeriodConfig ? 'flex flex-wrap gap-1' : 'grid grid-cols-4 gap-1'
        }`}
      >
        {periodOptions.map((option) => {
          const active = effectivePeriodType === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setPeriodType(option.id)}
              className={`${customPeriodConfig ? 'flex-auto whitespace-nowrap ' : ''}py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {hasMultipleCompanies && (
        <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-wrap gap-1 shadow-sm">
          <button
            type="button"
            onClick={() => setSelectedCompanyId('all')}
            className={`flex-auto text-center whitespace-nowrap py-2 px-2.5 rounded-xl text-[10px] font-bold transition-all ${
              effectiveCompanyFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.allCompanies}
          </button>
          {companies.map((c) => {
            const active = effectiveCompanyFilter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCompanyId(c.id)}
                className={`flex-auto text-center whitespace-nowrap py-2 px-2.5 rounded-xl text-[10px] font-bold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between shadow-sm">
        <button
          type="button"
          disabled={!canNavigatePeriod}
          onClick={() => handleNavigate(-1)}
          className={`p-2 rounded-xl text-indigo-600 transition-colors ${
            canNavigatePeriod ? 'hover:bg-slate-50 dark:hover:bg-slate-800' : 'opacity-30 cursor-not-allowed'
          }`}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="text-center">
          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
            {periodSubtitle}
          </p>
          <p className="font-bold text-slate-800 dark:text-slate-200 capitalize">{rangeDisplay}</p>
        </div>
        <button
          type="button"
          disabled={!canNavigatePeriod}
          onClick={() => handleNavigate(1)}
          className={`p-2 rounded-xl text-indigo-600 transition-colors ${
            canNavigatePeriod ? 'hover:bg-slate-50 dark:hover:bg-slate-800' : 'opacity-30 cursor-not-allowed'
          }`}
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {effectivePeriodType !== 'day' ? (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-500" />
              <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wide">
                {t.calendarTitle}
              </h3>
            </div>
            <div className="flex items-center gap-2.5 text-[9px] font-bold text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                {t.legendWorked}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                {t.legendHoliday}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-200 dark:bg-slate-700"></span>
                {t.legendEmpty}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {orderedWeekdays.map((dayLabel) => (
              <div
                key={dayLabel}
                className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider pb-1"
              >
                {dayLabel}
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            {stats.calendarWeeks.map((week, wIdx) => (
              <div key={wIdx} className="space-y-1.5">
                <div className="grid grid-cols-7 gap-1.5">
                  {week.cells.map((cell) => {
                    if (!cell.inPeriod) {
                      return (
                        <div
                          key={cell.dateStr}
                          className="h-14 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 border border-transparent opacity-30 flex items-start justify-center pt-1.5"
                        >
                          <span className="text-[10px] font-semibold text-slate-300 dark:text-slate-600">
                            {cell.date.getDate()}
                          </span>
                        </div>
                      );
                    }

                    const info = cell.info;
                    const isHoliday = Boolean(info?.hasHoliday);
                    const hasHours = Boolean(info && info.displayHours > 0);
                    const hasOT = Boolean(info && info.overtimeHours > 0);

                    let cellClass =
                      'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                    if (isHoliday) {
                      cellClass =
                        'bg-orange-50 dark:bg-orange-900/25 border-orange-200 dark:border-orange-800/60 text-orange-700 dark:text-orange-300';
                    } else if (hasHours) {
                      cellClass =
                        'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300';
                    }

                    return (
                      <button
                        type="button"
                        key={cell.dateStr}
                        onClick={() => setSelectedDateStr(cell.dateStr)}
                        aria-label={formatDisplayDate(cell.dateStr, settings.dateFormat)}
                        className={`h-14 rounded-xl border p-1 flex flex-col items-center justify-between transition-all cursor-pointer active:scale-95 hover:ring-2 ${
                          isHoliday ? 'hover:ring-orange-400/50' : 'hover:ring-indigo-400/50'
                        } ${cellClass}`}
                      >
                        <div className="w-full flex items-center justify-between px-0.5 leading-none">
                          <span className="text-[11px] font-black">{cell.date.getDate()}</span>
                          {hasOT && (
                            <span className="text-[9px] leading-none" aria-label={t.overtime}>
                              ⚡
                            </span>
                          )}
                        </div>
                        <span className="text-[9px] font-bold tracking-tight leading-none pb-0.5 whitespace-nowrap">
                          {hasHours && info ? `${formatHours(info.displayHours)}h` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {week.totalHours > 0 && (
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-1">
                    {formatHoursBreakdownLine(
                      t.periodWeek,
                      week.regularHours,
                      week.overtimeHours,
                      week.holidayHours,
                      t.otShort,
                      t.holiday
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-black text-slate-800 dark:text-slate-100 px-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span>{periodTotalLine}</span>
              <span className="whitespace-nowrap">
                · {stats.workedDays} {stats.workedDays === 1 ? t.daySingular : t.dayPlural}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-1">
            <Briefcase className="w-4 h-4 text-indigo-500" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wide">
              {t.dayEntries}
            </h3>
          </div>

          {stats.periodEntries.length > 0 ? (
            <div className="space-y-4">
              {stats.periodEntries.map((entry) => {
                const eff = getEntrySettings(entry, settings);
                const entryCompany = getCompanyById(settings, entry.companyId);
                const breakdown = calculateEarningsBreakdown(entry, eff);
                const realElapsedHours = (entry.isHoliday && !entry.holidayWorked)
                  ? 0
                  : calculateActualClockHours(entry, eff);
                const roundedRange = entry.isHoliday
                  ? {
                      start: entry.holidayWorked ? formatDisplayTime(entry.startTime, settings.timeFormat) : '',
                      end: entry.holidayWorked ? formatDisplayTime(entry.endTime, settings.timeFormat) : '',
                    }
                  : getRoundedTimeRange(entry, eff);

                return (
                  <div
                    key={entry.id}
                    className="bg-white dark:bg-slate-900 p-5 rounded-[28px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4"
                  >
                    <div className="flex justify-between items-start border-b border-slate-50 dark:border-slate-800 pb-3">
                      <div>
                        <p className="font-black text-slate-800 dark:text-slate-200 text-sm">
                          {parseLocalDate(entry.date).toLocaleDateString(locale, { weekday: 'short' }).toUpperCase()},{' '}
                          {formatDisplayDate(entry.date, settings.dateFormat)}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded">
                            <Building2 className="w-3 h-3" />
                            {entryCompany.name}
                          </span>
                          {entry.isHoliday && (
                            <span className="text-[9px] font-black text-orange-600 bg-orange-50 px-2 py-0.5 rounded uppercase tracking-tighter">
                              {entry.holidayWorked ? t.holidayWorked : t.holiday}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-sm font-black text-indigo-600 dark:text-indigo-400">
                        {displayCurrency} {formatMoney(breakdown.totalPay)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="bg-indigo-50 dark:bg-indigo-900/30 p-1.5 rounded-lg">
                            <Target className="w-3.5 h-3.5 text-indigo-600" />
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                              {t.roundedTime}
                            </p>
                            <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                              {formatHours(breakdown.totalHours)}h{' '}
                              <span className="text-[11px] font-bold text-indigo-500 opacity-80">
                                ({formatDecimalToHuman(breakdown.totalHours)})
                              </span>
                            </p>
                            <p className="text-[10px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                              {entry.isHoliday && !entry.holidayWorked
                                ? t.holiday
                                : `${roundedRange.start} - ${roundedRange.end}`}
                            </p>
                          </div>
                        </div>
                        {!entry.isHoliday && (
                          <div className="text-right">
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mb-0.5">
                              {t.regular}: {formatHours(breakdown.regularHours)}h (
                              {formatDecimalToHuman(breakdown.regularHours)})
                            </p>
                            <p className="text-xs font-bold text-slate-500">
                              {displayCurrency} {formatMoney(breakdown.regularPay)}
                            </p>
                          </div>
                        )}
                      </div>

                      {breakdown.holidayWorkedHours > 0 && (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="bg-orange-50 dark:bg-orange-900/20 p-1.5 rounded-lg">
                              <Umbrella className="w-3.5 h-3.5 text-orange-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                {t.holidayWorked}
                              </p>
                              <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                {formatHours(breakdown.holidayWorkedHours)}h{' '}
                                <span className="text-[11px] font-bold text-orange-500 opacity-80">
                                  ({formatDecimalToHuman(breakdown.holidayWorkedHours)})
                                </span>
                              </p>
                            </div>
                          </div>
                          <p className="text-xs font-bold text-orange-600">
                            {displayCurrency} {formatMoney(breakdown.holidayWorkedPay)}
                          </p>
                        </div>
                      )}

                      {breakdown.holidayPaidHours > 0 && (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="bg-orange-50 dark:bg-orange-900/20 p-1.5 rounded-lg">
                              <Umbrella className="w-3.5 h-3.5 text-orange-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                {t.holidayPaidLabel}
                              </p>
                              <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                {formatHours(breakdown.holidayPaidHours)}h{' '}
                                <span className="text-[11px] font-bold text-orange-500 opacity-80">
                                  ({formatDecimalToHuman(breakdown.holidayPaidHours)})
                                </span>
                              </p>
                            </div>
                          </div>
                          <p className="text-xs font-bold text-orange-600">
                            {displayCurrency} {formatMoney(breakdown.holidayPaidPay)}
                          </p>
                        </div>
                      )}

                      {(breakdown.overtimeHours > 0 || (eff.otEnabled && !entry.isHoliday)) && (
                        <div
                          className={`flex items-center justify-between ${
                            breakdown.overtimeHours > 0 ? 'opacity-100' : 'opacity-30'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <div className="bg-amber-50 dark:bg-amber-900/30 p-1.5 rounded-lg">
                              <Zap className="w-3.5 h-3.5 text-amber-600" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                {t.overtime}
                              </p>
                              <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                {formatHours(breakdown.overtimeHours)}h{' '}
                                <span className="text-[11px] font-bold text-amber-500 opacity-80">
                                  ({formatDecimalToHuman(breakdown.overtimeHours)})
                                </span>
                              </p>
                            </div>
                          </div>
                          <p className="text-xs font-bold text-amber-600">
                            {displayCurrency} {formatMoney(breakdown.overtimePay)}
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-between opacity-60 pt-2 border-t border-slate-50 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <div className="bg-slate-50 dark:bg-slate-800 p-1.5 rounded-lg">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                              {t.realTime}
                            </p>
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                              {entry.isHoliday && !entry.holidayWorked
                                ? t.holiday
                                : `${formatDisplayTime(entry.startTime, settings.timeFormat)} - ${formatDisplayTime(entry.endTime, settings.timeFormat)}`}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-slate-400">
                          {formatHours(realElapsedHours)}h ({formatDecimalToHuman(realElapsedHours)})
                        </span>
                      </div>

                      {entry.notes && (
                        <div className="mt-1 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                          <p className="text-[11px] text-slate-500 italic font-medium leading-relaxed">
                            "{entry.notes}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
              <Briefcase className="w-10 h-10 text-slate-200 dark:text-slate-800 mx-auto mb-3" />
              <p className="text-slate-400 text-sm font-medium">{t.noEntries}</p>
            </div>
          )}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wide">
              {t.summaryTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
              copied
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? t.copied : t.copy}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                <th className="py-2 pr-2">{t.summaryItem}</th>
                <th className="py-2 px-2 text-right">{t.summaryHours}</th>
                <th className="py-2 px-2 text-right">{t.summaryRate}</th>
                <th className="py-2 pl-2 text-right">{t.summaryAmount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-800/80 text-xs">
              {stats.summaryRows.map((row) => (
                <tr key={row.key} className="text-slate-700 dark:text-slate-300">
                  <td className="py-2.5 pr-2 font-semibold">{row.label}</td>
                  <td className="py-2.5 px-2 text-right font-semibold tabular-nums">
                    {formatHours(row.hours)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                    {row.rate !== null ? formatMoney(row.rate) : '—'}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-bold tabular-nums">
                    {formatMoney(row.pay)}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-100 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                <td className="pt-3 pb-1 pr-2 font-black">{t.grossTotal}</td>
                <td className="pt-3 pb-1 px-2 text-right font-black tabular-nums">
                  {formatHours(stats.totalGrossHours)}
                </td>
                <td className="pt-3 pb-1 px-2 text-right font-bold text-slate-400">—</td>
                <td className="pt-3 pb-1 pl-2 text-right font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {displayCurrency} {formatMoney(stats.totalEarnings)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {manualCopyText !== null && (
          <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {t.manualCopyHint}
              </p>
              <button
                type="button"
                onClick={() => setManualCopyText(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              ref={manualTextareaRef}
              readOnly
              rows={5}
              value={manualCopyText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full text-[11px] font-mono bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
            />
          </div>
        )}
      </div>

      {hasMultipleCompanies && effectiveCompanyFilter === 'all' && stats.companyBreakdown.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-500" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wide">
              {t.earningsByCompany}
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.companyBreakdown.map((item) => (
              <div key={item.company.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                    {item.company.name}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    {formatHours(item.hours)}h · {item.workedDays}{' '}
                    {item.workedDays === 1 ? t.daySingular : t.dayPlural}
                  </p>
                </div>
                <p className="text-sm font-black text-indigo-600 dark:text-indigo-400 tabular-nums flex-shrink-0">
                  {displayCurrency} {formatMoney(item.pay)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <CalendarDayModal
        dateStr={selectedDateStr}
        entries={companyFilteredEntries}
        settings={settings}
        onClose={() => setSelectedDateStr(null)}
        onEdit={onEdit}
        onDelete={onDelete}
        onAddForDate={onAddForDate}
      />
    </div>
  );
};

export default StatsView;
