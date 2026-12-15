import React, { useState } from 'react';
import { AppSettings, Company, PayFrequency } from '../types';
import { formatDisplayDate } from '../utils/timeUtils';
import { getPayScheduleSummary, isValidIsoDate } from '../utils/periodUtils';
import { translations } from '../utils/translations';
import TimePickerField from './ui/TimePickerField';
import ConfirmModal from './ConfirmModal';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Clock,
  DollarSign,
  Scale,
  Star,
  Trash2,
  Umbrella,
  Utensils,
  Zap,
  AlertCircle,
} from 'lucide-react';

interface CompanySettingsViewProps {
  company: Company;
  settings: AppSettings;
  isNew: boolean;
  isDefault: boolean;
  entryCount: number;
  totalCompanies: number;
  onChange: (updated: Company) => void;
  onSaveNew?: (created: Company) => void;
  onSetDefault: () => void;
  onDelete: () => void;
  onBack: () => void;
}

const CompanySettingsView: React.FC<CompanySettingsViewProps> = ({
  company,
  settings,
  isNew,
  isDefault,
  entryCount,
  totalCompanies,
  onChange,
  onSaveNew,
  onSetDefault,
  onDelete,
  onBack,
}) => {
  const t = translations[settings.language] || translations.en;
  const is12h = settings.timeFormat === '12h';
  const [nameError, setNameError] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const payFrequencyOptions: { id: PayFrequency; label: string }[] = [
    { id: 'daily', label: t.freqDaily },
    { id: 'weekly', label: t.freqWeekly },
    { id: 'biweekly', label: t.freqBiweekly },
    { id: 'semimonthly', label: t.freqSemimonthly },
    { id: 'monthly', label: t.freqMonthly },
    { id: 'custom', label: t.freqCustom },
  ];

  const activeFrequency: PayFrequency = company.payFrequency || 'biweekly';

  const payScheduleSummary = React.useMemo(
    () => getPayScheduleSummary(settings, company),
    [settings, company]
  );

  const isInvalidCustomSchedule =
    activeFrequency === 'custom' &&
    isValidIsoDate(company.payPeriodStartDate) &&
    isValidIsoDate(company.payCustomEndDate) &&
    company.payCustomEndDate < company.payPeriodStartDate;

  const canDelete = !isNew && entryCount === 0 && totalCompanies > 1;
  const deleteDisabledReason =
    entryCount > 0
      ? t.companyHasEntriesError
      : totalCompanies <= 1
        ? t.cannotDeleteLastCompany
        : '';

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.name.trim()) {
      setNameError(true);
      return;
    }
    onSaveNew?.({ ...company, name: company.name.trim() });
  };

  return (
    <div className="p-6 space-y-5 pb-28">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.backToSetup}
        </button>

        {!isNew && (
          <button
            type="button"
            onClick={onSetDefault}
            disabled={isDefault}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold transition-all ${
              isDefault
                ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-amber-300 active:scale-95'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isDefault ? 'fill-amber-500 text-amber-500' : ''}`} />
            {isDefault ? t.defaultCompany : t.setAsDefault}
          </button>
        )}
      </div>

      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Building2 className="w-6 h-6 text-indigo-600" />
          {isNew ? t.newCompany : company.name || t.company}
        </h2>
      </div>

      <form onSubmit={handleSaveNew} className="space-y-5">
        <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {t.companyName}
            </label>
            <input
              type="text"
              placeholder={t.companyName}
              className={`w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border outline-none font-bold text-slate-800 dark:text-slate-100 transition-all ${
                nameError
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-100 dark:border-slate-700 focus:border-indigo-500'
              }`}
              value={company.name}
              onChange={(e) => {
                setNameError(false);
                onChange({ ...company, name: e.target.value });
              }}
            />
            {nameError && (
              <p className="text-xs font-bold text-rose-500 flex items-center gap-1 pt-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {t.companyNameRequired}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-emerald-500" />
              {t.hourlyRate}
            </label>
            <input
              type="number"
              step="0.01"
              className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-emerald-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
              value={company.hourlyRate}
              onChange={(e) => onChange({ ...company, hourlyRate: parseFloat(e.target.value) || 0 })}
            />
          </div>
        </div>

        {/* Pay Schedule */}
        <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-[0.2em] flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5" />
            {t.paySchedule}
          </h3>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.payFrequency}</label>
            <div className="grid grid-cols-2 gap-2">
              {payFrequencyOptions.map((option) => {
                const active = activeFrequency === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      if (option.id === 'daily') {
                        onChange({
                          ...company,
                          payFrequency: 'daily',
                          payDailyOffsetDays: company.payDailyOffsetDays ?? 0,
                        });
                      } else {
                        onChange({ ...company, payFrequency: option.id });
                      }
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border border-slate-100 dark:border-slate-700'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeFrequency === 'daily' ? (
            <>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t.payDailyOffsetLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                  value={company.payDailyOffsetDays === undefined ? '' : company.payDailyOffsetDays}
                  onChange={(e) => {
                    const raw = e.target.value;
                    onChange({
                      ...company,
                      payDailyOffsetDays: raw === '' ? undefined : Math.max(0, parseInt(raw, 10) || 0),
                    });
                  }}
                />
              </div>

              {payScheduleSummary && (
                <div className="p-3.5 bg-blue-50/70 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-800/60 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                      {t.paySchedulePeriod}: {t.freqDaily}
                    </p>
                    <p className="text-[10px] font-semibold text-blue-600/80 dark:text-blue-400/80">
                      {payScheduleSummary.offsetDays === 0
                        ? t.payDailySameDay
                        : payScheduleSummary.offsetDays === 1
                          ? t.payDailyOneDayAfter
                          : t.payDailyDaysAfter.replace('{days}', String(payScheduleSummary.offsetDays))}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChange({ ...company, payDailyOffsetDays: undefined })}
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1"
                  >
                    {t.clearPaySchedule}
                  </button>
                </div>
              )}
            </>
          ) : activeFrequency === 'custom' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.startDate}</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    value={company.payPeriodStartDate || ''}
                    onChange={(e) => onChange({ ...company, payPeriodStartDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.endDate}</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    value={company.payCustomEndDate || ''}
                    onChange={(e) => onChange({ ...company, payCustomEndDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.payPeriodPayDate}</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    value={company.payPeriodPayDate || ''}
                    onChange={(e) => onChange({ ...company, payPeriodPayDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{t.repeatCycle}</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...company, payCustomRepeat: !company.payCustomRepeat })}
                  className={`w-12 h-6 rounded-full transition-all relative flex-shrink-0 ${
                    company.payCustomRepeat ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                      company.payCustomRepeat ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              {isInvalidCustomSchedule && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-600 dark:text-rose-400 text-xs font-bold">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{t.invalidDateRange}</span>
                </div>
              )}

              {payScheduleSummary && (
                <div className="p-3.5 bg-blue-50/70 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-800/60 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                      {t.paySchedulePeriod}: {formatDisplayDate(payScheduleSummary.refPeriod.startStr, settings.dateFormat)} – {formatDisplayDate(payScheduleSummary.refPeriod.endStr, settings.dateFormat)}
                      {payScheduleSummary.customDurationDays !== undefined && (
                        <> ({payScheduleSummary.customDurationDays} {payScheduleSummary.customDurationDays === 1 ? t.daySingular : t.dayPlural})</>
                      )}
                    </p>
                    <p className="text-[10px] font-semibold text-blue-600/80 dark:text-blue-400/80">
                      {payScheduleSummary.offsetDays === 0
                        ? t.payOffsetSameDay
                        : payScheduleSummary.offsetDays > 0
                          ? t.payOffsetDaysAfter.replace('{days}', String(payScheduleSummary.offsetDays))
                          : t.payOffsetDaysBefore.replace('{days}', String(Math.abs(payScheduleSummary.offsetDays)))}{' '}
                      · {payScheduleSummary.customRepeat ? t.repeatCycleOn : t.repeatCycleOff}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...company,
                        payPeriodStartDate: '',
                        payCustomEndDate: '',
                        payPeriodPayDate: '',
                        payCustomRepeat: false,
                      })
                    }
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1"
                  >
                    {t.clearPaySchedule}
                  </button>
                </div>
              )}

              {!payScheduleSummary && (company.payPeriodStartDate || company.payCustomEndDate || company.payPeriodPayDate) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...company,
                        payPeriodStartDate: '',
                        payCustomEndDate: '',
                        payPeriodPayDate: '',
                        payCustomRepeat: false,
                      })
                    }
                    className="text-[11px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 px-2 py-1"
                  >
                    {t.clearPaySchedule}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.payPeriodStart}</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    value={company.payPeriodStartDate || ''}
                    onChange={(e) => onChange({ ...company, payPeriodStartDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.payPeriodPayDate}</label>
                  <input
                    type="date"
                    className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-blue-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                    value={company.payPeriodPayDate || ''}
                    onChange={(e) => onChange({ ...company, payPeriodPayDate: e.target.value })}
                  />
                </div>
              </div>

              {(activeFrequency === 'semimonthly' || activeFrequency === 'monthly') && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium px-1">
                  {t.payScheduleHint}
                </p>
              )}

              {payScheduleSummary && (
                <div className="p-3.5 bg-blue-50/70 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-800/60 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                      {t.paySchedulePeriod}: {formatDisplayDate(payScheduleSummary.refPeriod.startStr, settings.dateFormat)} – {formatDisplayDate(payScheduleSummary.refPeriod.endStr, settings.dateFormat)}
                    </p>
                    <p className="text-[10px] font-semibold text-blue-600/80 dark:text-blue-400/80">
                      {payScheduleSummary.offsetDays === 0
                        ? t.payOffsetSameDay
                        : payScheduleSummary.offsetDays > 0
                          ? t.payOffsetDaysAfter.replace('{days}', String(payScheduleSummary.offsetDays))
                          : t.payOffsetDaysBefore.replace('{days}', String(Math.abs(payScheduleSummary.offsetDays)))}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChange({ ...company, payPeriodStartDate: '', payPeriodPayDate: '' })}
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1"
                  >
                    {t.clearPaySchedule}
                  </button>
                </div>
              )}

              {!payScheduleSummary && (company.payPeriodStartDate || company.payPeriodPayDate) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onChange({ ...company, payPeriodStartDate: '', payPeriodPayDate: '' })}
                    className="text-[11px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 px-2 py-1"
                  >
                    {t.clearPaySchedule}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Default Shift, Unpaid Break & Lunch */}
        <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h3 className="text-[10px] font-bold text-violet-600 uppercase tracking-[0.2em] flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" />
            {t.shiftAndBreak}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TimePickerField
              label={t.startTime}
              value={company.defaultStartTime}
              onChange={(val) => onChange({ ...company, defaultStartTime: val })}
              is12h={is12h}
              icon={<Clock className="w-5 h-5" />}
              colorClass="text-violet-500"
            />
            <TimePickerField
              label={t.endTime}
              value={company.defaultEndTime}
              onChange={(val) => onChange({ ...company, defaultEndTime: val })}
              is12h={is12h}
              icon={<Clock className="w-5 h-5" />}
              colorClass="text-rose-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.unpaidBreak}</label>
            <input
              type="number"
              className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-violet-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
              value={company.unpaidBreakMinutes}
              onChange={(e) => onChange({ ...company, unpaidBreakMinutes: parseInt(e.target.value) || 0 })}
            />
          </div>

          <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 transition-all">
            <div className="flex items-center gap-3">
              <Utensils className="text-violet-500 w-5 h-5" />
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t.includeLunch}</span>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...company, lunchEnabledDefault: !company.lunchEnabledDefault })}
              className={`w-12 h-6 rounded-full transition-all relative ${
                company.lunchEnabledDefault ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <div
                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                  company.lunchEnabledDefault ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Rounding & Overtime */}
        <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h3 className="text-[10px] font-bold text-amber-600 uppercase tracking-[0.2em] flex items-center gap-2">
            <Scale className="w-3.5 h-3.5" />
            {`${t.rounding} & ${t.overtime}`}
          </h3>

          <div className="flex items-center justify-between p-2">
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{t.rounding}</p>
              <p className="text-[10px] text-slate-400 font-medium">{t.roundingDesc}</p>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...company, roundingEnabled: !company.roundingEnabled })}
              className={`w-12 h-6 rounded-full transition-all relative ${
                company.roundingEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <div
                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                  company.roundingEnabled ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          {company.roundingEnabled && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t.clockInRound}</label>
                <input
                  type="number"
                  className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 outline-none font-bold text-slate-800 dark:text-slate-100"
                  value={company.clockInRoundingMinutes}
                  onChange={(e) => onChange({ ...company, clockInRoundingMinutes: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t.clockOutRound}</label>
                <input
                  type="number"
                  className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 outline-none font-bold text-slate-800 dark:text-slate-100"
                  value={company.clockOutRoundingMinutes}
                  onChange={(e) => onChange({ ...company, clockOutRoundingMinutes: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>
          )}

          <div className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

          <div className="flex items-center justify-between p-2">
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{t.overtime}</p>
              <p className="text-[10px] text-slate-400 font-medium">{t.otEnabled}</p>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...company, otEnabled: !company.otEnabled })}
              className={`w-12 h-6 rounded-full transition-all relative ${
                company.otEnabled ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <div
                className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                  company.otEnabled ? 'left-7' : 'left-1'
                }`}
              />
            </button>
          </div>

          {company.otEnabled && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t.otThreshold}</label>
                <input
                  type="number"
                  className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 outline-none font-bold text-slate-800 dark:text-slate-100"
                  value={company.otThresholdMinutes}
                  onChange={(e) => onChange({ ...company, otThresholdMinutes: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t.otMultiplier}</label>
                <input
                  type="number"
                  step="0.1"
                  className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 outline-none font-bold text-slate-800 dark:text-slate-100"
                  value={company.otRateMultiplier}
                  onChange={(e) => onChange({ ...company, otRateMultiplier: parseFloat(e.target.value) || 1.0 })}
                />
              </div>
            </div>
          )}
        </div>

        {/* Holiday */}
        <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <h3 className="text-[10px] font-bold text-orange-600 uppercase tracking-[0.2em] flex items-center gap-2">
            <Umbrella className="w-3.5 h-3.5" />
            {t.holiday}
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.holidayMultiplier}</label>
              <input
                type="number"
                step="0.1"
                className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-orange-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                value={company.holidayRateMultiplier}
                onChange={(e) => onChange({ ...company, holidayRateMultiplier: parseFloat(e.target.value) || 1.0 })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.holidayWorkedRate}</label>
              <input
                type="number"
                step="0.01"
                className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-orange-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                value={company.holidayWorkedRate}
                onChange={(e) => onChange({ ...company, holidayWorkedRate: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-1 col-span-2">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.holidayDefault}</label>
              <input
                type="number"
                step="0.5"
                className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-orange-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                value={company.holidayDefaultHours}
                onChange={(e) => onChange({ ...company, holidayDefaultHours: parseFloat(e.target.value) || 0 })}
              />
            </div>
          </div>
        </div>

        {isNew ? (
          <button
            type="submit"
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-[24px] font-bold text-base shadow-xl shadow-indigo-100 dark:shadow-none active:scale-[0.98] transition-all flex items-center justify-center gap-2"
          >
            <Check className="w-5 h-5" />
            {t.saveCompany}
          </button>
        ) : (
          <div className="space-y-2 pt-2">
            <button
              type="button"
              disabled={!canDelete}
              onClick={() => setConfirmDeleteOpen(true)}
              className={`w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 border transition-all ${
                canDelete
                  ? 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 active:scale-[0.98]'
                  : 'bg-slate-100 dark:bg-slate-800/50 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {t.deleteCompany}
            </button>
            {deleteDisabledReason && (
              <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 text-center">
                {deleteDisabledReason}
              </p>
            )}
          </div>
        )}
      </form>

      <ConfirmModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete();
        }}
        title={t.deleteCompany}
        message={t.deleteCompanyConfirm}
        confirmText={settings.language === 'pt' ? 'Excluir' : 'Delete'}
        cancelText={settings.language === 'pt' ? 'Cancelar' : 'Cancel'}
      />
    </div>
  );
};

export default CompanySettingsView;
