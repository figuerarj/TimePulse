import React, { useState, useEffect, useRef } from 'react';
import { TimeEntry, AppSettings } from '../types';
import { calculateActualClockHours, calculateWorkHours, formatDisplayDate, formatDisplayTime, calculateEarnings, calculateEarningsBreakdown, getRoundedTimeRange, formatDecimalToHuman, formatMoney, formatHours } from '../utils/timeUtils';
import { getCompanies, getCompanyById, getEntrySettings } from '../utils/companyUtils';
import {
  formatHoursBreakdownLine,
  getBiweeklyAnchorDate,
  getPeriodRange,
  isValidIsoDate,
  navigatePeriod,
} from '../utils/periodUtils';
import { translations } from '../utils/translations';
import { Edit2, Trash2, Search, Calendar, TrendingUp, Clock, Zap, Target, Umbrella, ChevronLeft, ChevronRight, X, AlertCircle, Building2 } from 'lucide-react';

type HistoryPeriodFilter = 'all' | 'week' | 'biweekly' | 'month' | 'custom';

const parseTypedDateToIso = (raw: string, format: 'DD/MM/YYYY' | 'MM/DD/YYYY'): string | null => {
  const match = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  const year = Number(match[3]);
  const day = format === 'DD/MM/YYYY' ? first : second;
  const month = format === 'DD/MM/YYYY' ? second : first;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

interface DateFilterFieldProps {
  label: string;
  value: string;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY';
  language: 'en' | 'pt';
  onChange: (isoDate: string) => void;
}

const DateFilterField: React.FC<DateFilterFieldProps> = ({
  label,
  value,
  dateFormat,
  language,
  onChange,
}) => {
  const [text, setText] = useState<string>(() => (value ? formatDisplayDate(value, dateFormat) : ''));
  const nativePickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setText(value ? formatDisplayDate(value, dateFormat) : '');
  }, [value, dateFormat]);

  const placeholder =
    dateFormat === 'DD/MM/YYYY'
      ? language === 'pt' ? 'DD/MM/AAAA' : 'DD/MM/YYYY'
      : language === 'pt' ? 'MM/DD/AAAA' : 'MM/DD/YYYY';

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let next = e.target.value;
    if (next.length > text.length) {
      if (/^\d{2}$/.test(next) || /^\d{2}\/\d{2}$/.test(next)) {
        next = `${next}/`;
      }
    }
    setText(next);

    if (next.trim() === '') {
      onChange('');
      return;
    }

    const parsed = parseTypedDateToIso(next, dateFormat);
    if (parsed) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (text.trim() === '') {
      onChange('');
      return;
    }
    const parsed = parseTypedDateToIso(text, dateFormat);
    if (parsed) {
      onChange(parsed);
      setText(formatDisplayDate(parsed, dateFormat));
    } else if (value) {
      setText(formatDisplayDate(value, dateFormat));
    }
  };

  const isInvalidText = text.trim() !== '' && !parseTypedDateToIso(text, dateFormat);

  return (
    <div
      className={`bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-2xl border shadow-sm transition-colors ${
        isInvalidText
          ? 'border-rose-300 dark:border-rose-800'
          : 'border-slate-200 dark:border-slate-800 focus-within:border-indigo-500'
      }`}
    >
      <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          placeholder={placeholder}
          value={text}
          onChange={handleTextChange}
          onBlur={handleBlur}
          className="w-full bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
        />
        <div className="relative flex-shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              const input = nativePickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
              if (input?.showPicker) {
                try {
                  input.showPicker();
                } catch {
                  input.focus();
                }
              } else {
                input?.focus();
              }
            }}
            className="p-1 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
            aria-label={label}
          >
            <Calendar className="w-4 h-4" />
          </button>
          <input
            ref={nativePickerRef}
            type="date"
            value={isValidIsoDate(value) ? value : ''}
            onChange={(e) => {
              const iso = e.target.value;
              onChange(iso);
              setText(iso ? formatDisplayDate(iso, dateFormat) : '');
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            aria-label={label}
          />
        </div>
      </div>
    </div>
  );
};

interface HistoryViewProps {
  entries: TimeEntry[];
  settings: AppSettings;
  onEdit: (entry: TimeEntry) => void;
  onDelete: (id: string) => void;
  onAdd?: () => void;
}

const HistoryView: React.FC<HistoryViewProps> = ({ entries, settings, onEdit, onDelete, onAdd }) => {
  const companies = React.useMemo(() => getCompanies(settings), [settings]);
  const hasMultipleCompanies = companies.length > 1;

  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState<HistoryPeriodFilter>('all');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('all');
  const [pivotDate, setPivotDate] = useState<Date>(() => new Date());
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const t = translations[settings.language] || translations.en;
  const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
  const displayCurrency = (settings.currency || '').toUpperCase();

  const effectiveCompanyFilter = React.useMemo(() => {
    if (!hasMultipleCompanies) return 'all';
    if (selectedCompanyId !== 'all' && companies.some((c) => c.id === selectedCompanyId)) {
      return selectedCompanyId;
    }
    return 'all';
  }, [hasMultipleCompanies, selectedCompanyId, companies]);

  const biweeklyAnchorDate = React.useMemo(
    () => getBiweeklyAnchorDate(settings, effectiveCompanyFilter),
    [settings, effectiveCompanyFilter]
  );

  const periodRange = React.useMemo(() => {
    if (periodFilter === 'week' || periodFilter === 'biweekly' || periodFilter === 'month') {
      return getPeriodRange(periodFilter, pivotDate, biweeklyAnchorDate);
    }
    return null;
  }, [periodFilter, pivotDate, biweeklyAnchorDate]);

  const isInvalidCustomRange =
    periodFilter === 'custom' &&
    isValidIsoDate(customFrom) &&
    isValidIsoDate(customTo) &&
    customTo < customFrom;

  const isFiltered =
    periodFilter !== 'all' ||
    search.trim().length > 0 ||
    effectiveCompanyFilter !== 'all';

  const handleClearFilters = () => {
    setSearch('');
    setPeriodFilter('all');
    setSelectedCompanyId('all');
    setPivotDate(new Date());
    setCustomFrom('');
    setCustomTo('');
  };

  const formatShortDay = (date: Date) => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    return settings.dateFormat === 'DD/MM/YYYY' ? `${dd}/${mm}` : `${mm}/${dd}`;
  };

  const rangeDisplay = React.useMemo(() => {
    if (!periodRange) return '';
    if (periodFilter === 'month') {
      return periodRange.start.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    }
    if (periodRange.start.getFullYear() !== periodRange.end.getFullYear()) {
      return `${formatDisplayDate(periodRange.startStr, settings.dateFormat)} - ${formatDisplayDate(periodRange.endStr, settings.dateFormat)}`;
    }
    return `${formatShortDay(periodRange.start)} - ${formatShortDay(periodRange.end)}`;
  }, [periodRange, periodFilter, locale, settings.dateFormat]);

  const periodSubtitle = React.useMemo(() => {
    switch (periodFilter) {
      case 'week':
        return t.weekStart;
      case 'biweekly':
        return t.periodBiweekly;
      case 'month':
        return t.periodMonth;
      default:
        return '';
    }
  }, [periodFilter, t]);

  const filteredEntries = React.useMemo(() => {
    const trimmed = search.trim();
    const lowered = trimmed.toLowerCase();

    return entries.filter((e) => {
      if (effectiveCompanyFilter !== 'all') {
        if (getCompanyById(settings, e.companyId).id !== effectiveCompanyFilter) {
          return false;
        }
      }

      if (trimmed) {
        const matchesRawDate = (e.date || '').includes(trimmed);
        const matchesFormattedDate = formatDisplayDate(e.date, settings.dateFormat).includes(trimmed);
        const matchesNotes = (e.notes || '').toLowerCase().includes(lowered);
        if (!matchesRawDate && !matchesFormattedDate && !matchesNotes) {
          return false;
        }
      }

      if (periodRange) {
        if (e.date < periodRange.startStr || e.date > periodRange.endStr) {
          return false;
        }
      } else if (periodFilter === 'custom') {
        if (isInvalidCustomRange) return false;
        if (isValidIsoDate(customFrom) && e.date < customFrom) return false;
        if (isValidIsoDate(customTo) && e.date > customTo) return false;
      }

      return true;
    });
  }, [entries, settings, effectiveCompanyFilter, search, periodRange, periodFilter, customFrom, customTo, isInvalidCustomRange]);

  const filteredTotals = React.useMemo(() => {
    let regularHours = 0;
    let overtimeHours = 0;
    let holidayHours = 0;
    let totalEarnings = 0;
    const workedDates = new Set<string>();

    filteredEntries.forEach((entry) => {
      const b = calculateEarningsBreakdown(entry, settings);
      regularHours += b.regularHours;
      overtimeHours += b.overtimeHours;
      holidayHours += b.holidayWorkedHours + b.holidayPaidHours;
      totalEarnings += b.totalPay;

      const entryWorked = b.regularHours + b.overtimeHours + b.holidayWorkedHours;
      if (entryWorked > 0) {
        workedDates.add(entry.date);
      }
    });

    return {
      regularHours,
      overtimeHours,
      holidayHours,
      totalEarnings,
      workedDays: workedDates.size,
      totalLine: formatHoursBreakdownLine(
        'Total',
        regularHours,
        overtimeHours,
        holidayHours,
        t.otShort,
        t.holiday,
        formatHours
      ),
    };
  }, [filteredEntries, settings, t.otShort, t.holiday]);

  const getStartOfWeek = (date: string) => {
    const d = new Date(date + 'T12:00:00');
    const day = d.getDay();
    const diff = d.getDate() - day;
    const start = new Date(d.setDate(diff));
    return start.toISOString().split('T')[0];
  };

  const getWeekStats = (weekStartDate: string, allEntries: TimeEntry[]) => {
    const start = new Date(weekStartDate + 'T00:00:00');
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const weekEntries = allEntries.filter(e => {
      const d = new Date(e.date + 'T12:00:00');
      return d >= start && d <= end;
    });

    const hours = weekEntries.reduce((acc, curr) => 
      acc + calculateWorkHours(curr, settings, true), 0
    );
    const earnings = weekEntries.reduce((acc, curr) => acc + calculateEarnings(curr, settings), 0);

    return { hours, earnings };
  };

  const groupedEntries = React.useMemo(() => {
    const groups: { [key: string]: TimeEntry[] } = {};
    filteredEntries.forEach(e => {
      const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
      const month = new Date(e.date + 'T12:00:00').toLocaleDateString(locale, { month: 'long', year: 'numeric' });
      if (!groups[month]) groups[month] = [];
      groups[month].push(e);
    });
    return Object.entries(groups);
  }, [filteredEntries, settings.language]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t.history}</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">{t.reviewLogs}</p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
          <input 
            type="text" 
            placeholder={t.searchPlaceholder} 
            className="w-full pl-12 pr-20 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 dark:text-slate-200 transition-all shadow-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {isFiltered && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              {t.clearFilters}
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-wrap gap-1 shadow-sm">
          {(
            [
              { id: 'all', label: t.filterAll },
              { id: 'week', label: t.periodWeek },
              { id: 'biweekly', label: t.periodBiweekly },
              { id: 'month', label: t.periodMonth },
              { id: 'custom', label: t.filterCustom },
            ] as { id: HistoryPeriodFilter; label: string }[]
          ).map((option) => {
            const active = periodFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setPeriodFilter(option.id)}
                className={`flex-auto text-center whitespace-nowrap py-2 px-2 rounded-xl text-[10px] font-bold transition-all ${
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

        {(periodFilter === 'week' || periodFilter === 'biweekly' || periodFilter === 'month') && (
          <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between shadow-sm">
            <button
              type="button"
              onClick={() => setPivotDate((prev) => navigatePeriod(periodFilter, prev, -1))}
              className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-indigo-600 transition-colors"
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
              onClick={() => setPivotDate((prev) => navigatePeriod(periodFilter, prev, 1))}
              className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-indigo-600 transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        )}

        {periodFilter === 'custom' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <DateFilterField
                label={t.fromDate}
                value={customFrom}
                dateFormat={settings.dateFormat}
                language={settings.language}
                onChange={setCustomFrom}
              />
              <DateFilterField
                label={t.toDate}
                value={customTo}
                dateFormat={settings.dateFormat}
                language={settings.language}
                onChange={setCustomTo}
              />
            </div>
            {isInvalidCustomRange && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-600 dark:text-rose-400 text-xs font-bold">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{t.invalidDateRange}</span>
              </div>
            )}
          </div>
        )}

        {isFiltered && !isInvalidCustomRange && (
          <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-1">
            <div className="text-xs font-black text-slate-800 dark:text-slate-100 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span>{filteredTotals.totalLine}</span>
              <span className="whitespace-nowrap">
                · {filteredTotals.workedDays} {filteredTotals.workedDays === 1 ? t.daySingular : t.dayPlural}
              </span>
            </div>
            <p className="text-xs font-black text-indigo-600 dark:text-indigo-400">
              {t.grossTotal}: {displayCurrency} {formatMoney(filteredTotals.totalEarnings)}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-8 pb-12">
        {groupedEntries.map(([month, monthEntries]) => (
          <div key={month} className="space-y-3">
            <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1 capitalize">{month}</h3>
            <div className="space-y-4">
              {monthEntries.map((entry, index) => {
                const effSettings = getEntrySettings(entry, settings);
                const entryCompany = getCompanyById(settings, entry.companyId);
                const breakdown = calculateEarningsBreakdown(entry, effSettings);
                const realElapsedHours = (entry.isHoliday && !entry.holidayWorked)
                  ? 0
                  : calculateActualClockHours(entry, effSettings);
                const roundedRange = entry.isHoliday
                  ? {
                      start: entry.holidayWorked ? formatDisplayTime(entry.startTime, settings.timeFormat) : '',
                      end: entry.holidayWorked ? formatDisplayTime(entry.endTime, settings.timeFormat) : ''
                    }
                  : getRoundedTimeRange(entry, effSettings);

                const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
                const currentWeek = getStartOfWeek(entry.date);
                const prevEntry = monthEntries[index - 1];
                const isNewWeek = !prevEntry || getStartOfWeek(prevEntry.date) !== currentWeek;
                const weekStats = isNewWeek ? getWeekStats(currentWeek, entries) : null;

                return (
                  <React.Fragment key={entry.id}>
                    {isNewWeek && weekStats && (
                      <div className="pt-6 pb-2">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800"></div>
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {t.weekStart} {formatDisplayDate(currentWeek, settings.dateFormat)}
                          </span>
                          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800"></div>
                        </div>
                        <div className="flex justify-between px-4 bg-indigo-50 dark:bg-indigo-950/30 py-3 rounded-2xl border border-indigo-100 dark:border-indigo-900/50">
                          <p className="text-xs font-black text-indigo-700 dark:text-indigo-400 flex items-center gap-1">
                             <TrendingUp className="w-3 h-3" />
                             {displayCurrency} {formatMoney(weekStats.earnings)}
                          </p>
                          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                             {formatHours(weekStats.hours)}h ({formatDecimalToHuman(weekStats.hours)}) Total
                          </p>
                        </div>
                      </div>
                    )}
                    
                    <div className="bg-white dark:bg-slate-900 p-5 rounded-[28px] border border-slate-100 dark:border-slate-800 shadow-sm relative overflow-hidden active:bg-slate-50 dark:active:bg-slate-800/50 transition-all group hover:border-indigo-200 dark:hover:border-indigo-900/40">
                      
                      <div className="flex justify-between items-start mb-4 border-b border-slate-50 dark:border-slate-800 pb-3">
                        <div>
                          <p className="font-black text-slate-800 dark:text-slate-200 text-sm">
                            {new Date(entry.date + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short' }).toUpperCase()}, {formatDisplayDate(entry.date, settings.dateFormat)}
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
                        <div className="flex gap-1">
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEdit(entry);
                            }} 
                            className="p-3 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-xl transition-all active:scale-90"
                          >
                            <Edit2 className="w-5 h-5" />
                          </button>
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(entry.id);
                            }} 
                            className="p-3 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl transition-all active:scale-90"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="bg-indigo-50 dark:bg-indigo-900/30 p-1.5 rounded-lg">
                                    <Target className="w-3.5 h-3.5 text-indigo-600" />
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.roundedTime}</p>
                                    <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                      {formatHours(breakdown.totalHours)}h <span className="text-[11px] font-bold text-indigo-500 opacity-80">({formatDecimalToHuman(breakdown.totalHours)})</span>
                                    </p>
                                    <p className="text-[10px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                                        {entry.isHoliday && !entry.holidayWorked ? t.holiday : `${roundedRange.start} - ${roundedRange.end}`}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                {!entry.isHoliday && (
                                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mb-0.5">{t.regular}: {formatHours(breakdown.regularHours)}h ({formatDecimalToHuman(breakdown.regularHours)})</p>
                                )}
                                <p className="text-xs font-bold text-slate-500">{displayCurrency} {formatMoney(breakdown.totalPay)}</p>
                            </div>
                        </div>

                        {breakdown.holidayWorkedHours > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="bg-orange-50 dark:bg-orange-900/20 p-1.5 rounded-lg">
                                        <Umbrella className="w-3.5 h-3.5 text-orange-500" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.holidayWorked}</p>
                                        <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                          {formatHours(breakdown.holidayWorkedHours)}h <span className="text-[11px] font-bold text-orange-500 opacity-80">({formatDecimalToHuman(breakdown.holidayWorkedHours)})</span>
                                        </p>
                                    </div>
                                </div>
                                <p className="text-xs font-bold text-orange-600">{displayCurrency} {formatMoney(breakdown.holidayWorkedPay)}</p>
                            </div>
                        )}

                        {breakdown.holidayPaidHours > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="bg-orange-50 dark:bg-orange-900/20 p-1.5 rounded-lg">
                                        <Umbrella className="w-3.5 h-3.5 text-orange-500" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.holidayPaidLabel}</p>
                                        <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                          {formatHours(breakdown.holidayPaidHours)}h <span className="text-[11px] font-bold text-orange-500 opacity-80">({formatDecimalToHuman(breakdown.holidayPaidHours)})</span>
                                        </p>
                                    </div>
                                </div>
                                <p className="text-xs font-bold text-orange-600">{displayCurrency} {formatMoney(breakdown.holidayPaidPay)}</p>
                            </div>
                        )}

                        {(breakdown.overtimeHours > 0 || (effSettings.otEnabled && !entry.isHoliday)) && (
                            <div className={`flex items-center justify-between ${breakdown.overtimeHours > 0 ? 'opacity-100' : 'opacity-30'}`}>
                                <div className="flex items-center gap-2">
                                    <div className="bg-amber-50 dark:bg-amber-900/30 p-1.5 rounded-lg">
                                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.overtime}</p>
                                        <p className="text-sm font-black text-slate-700 dark:text-slate-300">
                                          {formatHours(breakdown.overtimeHours)}h <span className="text-[11px] font-bold text-amber-500 opacity-80">({formatDecimalToHuman(breakdown.overtimeHours)})</span>
                                        </p>
                                    </div>
                                </div>
                                <p className="text-xs font-bold text-amber-600">{displayCurrency} {formatMoney(breakdown.overtimePay)}</p>
                            </div>
                        )}

                        <div className="flex items-center justify-between opacity-60 pt-2 border-t border-slate-50 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <div className="bg-slate-50 dark:bg-slate-800 p-1.5 rounded-lg">
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.realTime}</p>
                                    <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                        {entry.isHoliday && !entry.holidayWorked ? t.holiday : `${formatDisplayTime(entry.startTime, settings.timeFormat)} - ${formatDisplayTime(entry.endTime, settings.timeFormat)}`}
                                    </p>
                                </div>
                            </div>
                            <span className="text-[10px] font-medium text-slate-400">{formatHours(realElapsedHours)}h ({formatDecimalToHuman(realElapsedHours)})</span>
                        </div>

                        {entry.notes && (
                            <div className="mt-1 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                                <p className="text-[11px] text-slate-500 italic font-medium leading-relaxed">"{entry.notes}"</p>
                            </div>
                        )}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ))}
        {filteredEntries.length === 0 && (
          <div className="text-center py-16 text-slate-400 dark:text-slate-600 flex flex-col items-center gap-3">
             <Calendar className="w-12 h-12 opacity-10" />
             <p className="font-medium">{isFiltered ? t.noEntriesFound : t.noEntries}</p>
             {isFiltered && (
               <button
                 type="button"
                 onClick={handleClearFilters}
                 className="px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
               >
                 {t.clearFilters}
               </button>
             )}
          </div>
        )}
      </div>
    </div>
  );
};

export default HistoryView;