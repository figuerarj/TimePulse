import React, { useEffect } from 'react';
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
import { getCompanyById, getEntrySettings } from '../utils/companyUtils';
import { parseLocalDate } from '../utils/periodUtils';
import { translations } from '../utils/translations';
import {
  Building2,
  Calendar,
  Clock,
  Edit2,
  Plus,
  Target,
  Trash2,
  Umbrella,
  X,
  Zap,
} from 'lucide-react';

interface CalendarDayModalProps {
  dateStr: string | null;
  entries: TimeEntry[];
  settings: AppSettings;
  onClose: () => void;
  onEdit?: (entry: TimeEntry) => void;
  onDelete?: (id: string) => void;
  onAddForDate?: (dateStr: string) => void;
}

const CalendarDayModal: React.FC<CalendarDayModalProps> = ({
  dateStr,
  entries,
  settings,
  onClose,
  onEdit,
  onDelete,
  onAddForDate,
}) => {
  const t = translations[settings.language] || translations.en;
  const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
  const displayCurrency = (settings.currency || '').toUpperCase();

  useEffect(() => {
    if (!dateStr) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dateStr, onClose]);

  if (!dateStr) return null;

  const dayEntries = entries
    .filter((entry) => entry.date === dateStr)
    .sort((a, b) => (b.startTime || '').localeCompare(a.startTime || ''));

  const parsedDate = parseLocalDate(dateStr);
  const weekdayLong = parsedDate.toLocaleDateString(locale, { weekday: 'long' });
  const formattedDate = formatDisplayDate(dateStr, settings.dateFormat);

  const dayTotals = dayEntries.reduce(
    (acc, entry) => {
      const b = calculateEarningsBreakdown(entry, settings);
      acc.hours += b.totalHours;
      acc.pay += b.totalPay;
      return acc;
    },
    { hours: 0, pay: 0 }
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-day-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-slate-50 dark:bg-slate-950 w-full max-w-md rounded-t-[36px] sm:rounded-[36px] shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300 border border-slate-200/80 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-white dark:bg-slate-900 px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="bg-indigo-50 dark:bg-indigo-900/30 p-2.5 rounded-2xl text-indigo-600 dark:text-indigo-400">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest capitalize">
                {weekdayLong}
              </p>
              <h3
                id="calendar-day-modal-title"
                className="text-lg font-black text-slate-800 dark:text-slate-100"
              >
                {formattedDate}
              </h3>
              {dayEntries.length > 0 && (
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {formatHours(dayTotals.hours)}h ({formatDecimalToHuman(dayTotals.hours)}) · {displayCurrency}{' '}
                  {formatMoney(dayTotals.pay)}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModal}
            className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[72vh] overflow-y-auto no-scrollbar space-y-4">
          {dayEntries.length > 0 ? (
            dayEntries.map((entry) => {
              const effSettings = getEntrySettings(entry, settings);
              const entryCompany = getCompanyById(settings, entry.companyId);
              const breakdown = calculateEarningsBreakdown(entry, effSettings);
              const realElapsedHours =
                entry.isHoliday && !entry.holidayWorked
                  ? 0
                  : calculateActualClockHours(entry, effSettings);
              const roundedRange = entry.isHoliday
                ? {
                    start: entry.holidayWorked ? formatDisplayTime(entry.startTime, settings.timeFormat) : '',
                    end: entry.holidayWorked ? formatDisplayTime(entry.endTime, settings.timeFormat) : '',
                  }
                : getRoundedTimeRange(entry, effSettings);

              return (
                <div
                  key={entry.id}
                  className="bg-white dark:bg-slate-900 p-5 rounded-[28px] border border-slate-100 dark:border-slate-800 shadow-sm relative overflow-hidden"
                >
                  <div className="flex justify-between items-start mb-4 border-b border-slate-50 dark:border-slate-800 pb-3">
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
                          <span className="text-[9px] font-black text-orange-600 bg-orange-50 dark:bg-orange-900/20 px-2 py-0.5 rounded uppercase tracking-tighter">
                            {entry.holidayWorked ? t.holidayWorked : t.holiday}
                          </span>
                        )}
                      </div>
                    </div>

                    {(onEdit || onDelete) && (
                      <div className="flex gap-1">
                        {onEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(entry)}
                            aria-label={t.editEntry}
                            className="p-2.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-xl transition-all active:scale-90"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            onClick={() => onDelete(entry.id)}
                            aria-label={t.deleteConfirm}
                            className="p-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl transition-all active:scale-90"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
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
                      <div className="text-right">
                        {!entry.isHoliday && (
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mb-0.5">
                            {t.regular}: {formatHours(breakdown.regularHours)}h (
                            {formatDecimalToHuman(breakdown.regularHours)})
                          </p>
                        )}
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
                          {displayCurrency} {formatMoney(breakdown.totalPay)}
                        </p>
                      </div>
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

                    {(breakdown.overtimeHours > 0 || (effSettings.otEnabled && !entry.isHoliday)) && (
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
            })
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
              <Calendar className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-slate-400 dark:text-slate-500 text-sm font-medium">
                {t.noEntriesForDay}
              </p>
              {onAddForDate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddForDate(dateStr);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-bold shadow-md active:scale-95 transition-all"
                >
                  <Plus className="w-4 h-4" />
                  {t.newEntry}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CalendarDayModal;
