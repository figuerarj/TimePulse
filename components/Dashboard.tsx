import React, { useState } from 'react';
import { TimeEntry, AppSettings } from '../types';
import { calculateWorkHours, calculateEarnings, calculateOvertimeMinutes, getRoundedTimeRange, formatDisplayTime, formatDecimalToHuman, formatMoney, formatHours } from '../utils/timeUtils';
import { getCompanies, getCompanyById, getDefaultCompany, getEntrySettings } from '../utils/companyUtils';
import { getWeekPayDates } from '../utils/periodUtils';
import { translations } from '../utils/translations';
import { Clock, Calendar, Briefcase, PlusCircle, Umbrella, Wallet, ArrowUpRight, Zap } from 'lucide-react';
import CalendarDayModal from './CalendarDayModal';

interface DashboardProps {
  entries: TimeEntry[];
  settings: AppSettings;
  onAddClick: () => void;
  onSeeAll: () => void;
  onStatsClick: () => void;
  onEdit?: (entry: TimeEntry) => void;
  onDelete?: (id: string) => void;
  onAddForDate?: (dateStr: string) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ entries, settings, onAddClick, onSeeAll, onStatsClick, onEdit, onDelete, onAddForDate }) => {
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const t = translations[settings.language] || translations.en;
  const displayCurrency = (settings.currency || '').toUpperCase();

  const stats = React.useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek;
    const weekStart = new Date(now.setDate(diff));
    weekStart.setHours(0, 0, 0, 0);
    
    const weekEntries = entries.filter(e => new Date(e.date + 'T12:00:00') >= weekStart);
    
    const totalWeekHours = weekEntries.reduce((acc, curr) => 
      acc + calculateWorkHours(curr, settings, true), 0
    );

    const totalOvertimeMin = weekEntries.reduce((acc, curr) => 
      acc + calculateOvertimeMinutes(curr, settings), 0
    );

    const earnings = weekEntries.reduce((acc, curr) => {
      return acc + calculateEarnings(curr, settings);
    }, 0);

    const formatDate = (date: Date) => date.toLocaleDateString(settings.language === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: '2-digit' });
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    const weekRange = `${t.week} ${formatDate(weekStart)} - ${formatDate(weekEnd)}`;

    const recentActivity = entries.slice(0, 3);
    const goalHours = Number(settings.weeklyGoalHours) > 0 ? Number(settings.weeklyGoalHours) : 40;
    const goalProgress = Math.min(100, (totalWeekHours / goalHours) * 100);
    const goalPercent = Math.round((totalWeekHours / goalHours) * 100);
    const remainingHours = Math.max(0, goalHours - totalWeekHours);
    const companies = getCompanies(settings);
    const defaultCompany = getDefaultCompany(settings);
    const hasMultipleCompanies = companies.length > 1;
    const hasNonDefaultEntries =
      hasMultipleCompanies &&
      weekEntries.some((e) => getCompanyById(settings, e.companyId).id !== defaultCompany.id);

    const companyWeekMap = new Map<string, { hours: number; pay: number; dates: string[] }>();
    if (hasNonDefaultEntries) {
      weekEntries.forEach((curr) => {
        const comp = getCompanyById(settings, curr.companyId);
        const eff = getEntrySettings(curr, settings);
        const currentAcc = companyWeekMap.get(comp.id) || { hours: 0, pay: 0, dates: [] };
        currentAcc.hours += calculateWorkHours(curr, eff, true);
        currentAcc.pay += calculateEarnings(curr, eff);
        currentAcc.dates.push(curr.date);
        companyWeekMap.set(comp.id, currentAcc);
      });
    }

    const companyWeekBreakdown = hasNonDefaultEntries
      ? companies
          .filter((c) => companyWeekMap.has(c.id))
          .map((c) => {
            const acc = companyWeekMap.get(c.id)!;
            return {
              company: c,
              hours: acc.hours,
              pay: acc.pay,
              payDates: getWeekPayDates(weekStart, settings, c, acc.dates),
            };
          })
      : [];

    const defaultWorkedDates = weekEntries.map((e) => e.date);
    const payDates = hasNonDefaultEntries
      ? []
      : getWeekPayDates(weekStart, settings, defaultCompany, defaultWorkedDates);

    return {
      weekHours: totalWeekHours,
      weekOT: totalOvertimeMin / 60,
      earnings,
      activeDays: new Set(weekEntries.map(e => e.date)).size,
      weekRange,
      recentActivity,
      goalHours,
      goalProgress,
      goalPercent,
      remainingHours,
      payDates,
      companyWeekBreakdown
    };
  }, [entries, settings, t]);

  const locale = settings.language === 'pt' ? 'pt-BR' : 'en-US';
  const formatPayDate = (date: Date) =>
    date.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-start">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t.hello}, {settings.userName} 👋</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm italic font-medium">{t.focus}</p>
        </div>
        <button onClick={onAddClick} className="flex items-center justify-center w-10 h-10 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-200 dark:shadow-none hover:bg-indigo-700 transition-all active:scale-90">
          <PlusCircle className="w-6 h-6" />
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
              <Wallet className="w-3 h-3" />
              {t.weekEarnings}
          </div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{stats.weekRange}</span>
        </div>
        
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 rounded-[32px] p-7 text-white shadow-2xl shadow-indigo-200 dark:shadow-none relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl group-hover:bg-white/15 transition-all duration-700"></div>
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-400/20 rounded-full -ml-10 -mb-10 blur-2xl"></div>
            
            <div className="flex justify-between items-start relative z-10">
              <div>
                  <h3 className="text-4xl font-black mt-1 tracking-tight drop-shadow-sm">
                    <span className="text-xl font-medium opacity-70 mr-1.5">{displayCurrency}</span>
                    {formatMoney(stats.earnings)}
                  </h3>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold backdrop-blur-sm border border-white/10">
                      {formatHours(stats.weekHours)}h ({formatDecimalToHuman(stats.weekHours)})
                    </span>
                    {stats.weekOT > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/30 text-[10px] font-black backdrop-blur-sm border border-amber-400/30 flex items-center gap-1">
                        <Zap className="w-2 h-2" />
                        {formatHours(stats.weekOT)}h ({formatDecimalToHuman(stats.weekOT)})
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold backdrop-blur-sm border border-white/10">
                      {stats.activeDays} {t.activeDays}
                    </span>
                  </div>
              </div>
              <button 
                onClick={onStatsClick} 
                className="bg-white/20 p-3 rounded-2xl backdrop-blur-md hover:bg-white/30 transition-all active:scale-95 group/btn border border-white/20"
              >
                  <ArrowUpRight className="w-6 h-6 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
              </button>
            </div>
            
            {stats.companyWeekBreakdown.length > 0 ? (
              <div className="mt-4 relative z-10 space-y-2 bg-white/10 backdrop-blur-sm rounded-2xl p-3 border border-white/15">
                {stats.companyWeekBreakdown.map((item) => (
                  <div key={item.company.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{item.company.name}</p>
                      {item.payDates.length > 0 && (
                        <p className="text-[10px] font-medium text-indigo-100/80 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-indigo-200 flex-shrink-0" />
                          <span className="truncate">
                            {t.payDateLabel}: {item.payDates.map(formatPayDate).join(' · ')} {t.payDateEst}
                          </span>
                        </p>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="font-black text-white tabular-nums">
                        {displayCurrency} {formatMoney(item.pay)}
                      </p>
                      <p className="text-[10px] font-bold text-indigo-100/80 tabular-nums">
                        {formatHours(item.hours)}h
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              stats.payDates.length > 0 && (
                <div className="mt-3 relative z-10 flex items-center gap-1.5 text-[11px] font-bold text-indigo-100/90">
                  <Calendar className="w-3.5 h-3.5 text-indigo-200 flex-shrink-0" />
                  <span>
                    {t.payDateLabel}: {stats.payDates.map(formatPayDate).join(' · ')} {t.payDateEst}
                  </span>
                </div>
              )
            )}

            <div className={`${stats.payDates.length > 0 || stats.companyWeekBreakdown.length > 0 ? 'mt-6' : 'mt-8'} relative z-10`}>
              <div className="flex justify-between items-end mb-2">
                <p className="text-[10px] font-bold text-indigo-100/80 uppercase tracking-widest">{t.goalProgress}</p>
                <p className="text-xs font-black">
                  {formatHours(stats.weekHours)}h / {formatHours(stats.goalHours)}h · {stats.goalPercent}%
                </p>
              </div>
              <div className="h-2.5 w-full bg-black/20 rounded-full overflow-hidden backdrop-blur-sm p-0.5">
                <div 
                  className="h-full bg-white rounded-full transition-all duration-1000 ease-out shadow-[0_0_8px_rgba(255,255,255,0.5)]" 
                  style={{ width: `${stats.goalProgress}%` }}
                ></div>
              </div>
              <p className="text-[10px] font-bold text-indigo-100/80 mt-1.5 text-right">
                {stats.remainingHours >= 0.005
                  ? `${formatHours(stats.remainingHours)}h ${t.remaining}`
                  : t.goalReached}
              </p>
            </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-center px-1">
          <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-indigo-600" />
            {t.recentActivity}
          </h3>
          <button onClick={onSeeAll} className="text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:underline active:opacity-60 transition-opacity">{t.seeAll}</button>
        </div>
        <div className="space-y-3">
          {stats.recentActivity.length > 0 ? (
            stats.recentActivity.map(entry => {
              const eff = getEntrySettings(entry, settings);
              const otHours = calculateOvertimeMinutes(entry, eff) / 60;
              const workHours = calculateWorkHours(entry, eff, true);
              
              const roundedRange = eff.roundingEnabled ? getRoundedTimeRange(entry, eff) : null;
              const timeDisplay = roundedRange 
                ? `${roundedRange.start} - ${roundedRange.end}` 
                : `${formatDisplayTime(entry.startTime, settings.timeFormat)} - ${formatDisplayTime(entry.endTime, settings.timeFormat)}`;

              return (
              <div 
                key={entry.id} 
                role="button"
                tabIndex={0}
                onClick={() => setSelectedDateStr(entry.date)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDateStr(entry.date);
                  }
                }}
                className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center gap-4 shadow-sm hover:shadow-md transition-all active:scale-[0.98] group/entry cursor-pointer hover:border-indigo-200 dark:hover:border-indigo-900/50"
              >
                <div className={`p-3 rounded-xl border transition-colors ${entry.isHoliday ? 'bg-orange-50 border-orange-100 dark:bg-orange-900/20 dark:border-orange-800' : 'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 group-hover/entry:bg-indigo-50 dark:group-hover/entry:bg-indigo-950/30 group-hover/entry:border-indigo-100 dark:group-hover/entry:border-indigo-900/40'}`}>
                  {entry.isHoliday ? <Umbrella className="w-5 h-5 text-orange-500" /> : <Clock className="w-5 h-5 text-indigo-600" />}
                </div>
                <div className="flex-1">
                  <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                    {new Date(entry.date + 'T12:00:00').toLocaleDateString(settings.language === 'pt' ? 'pt-BR' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                     <p className="text-[11px] text-slate-500 font-medium">
                      {entry.isHoliday && !entry.holidayWorked ? t.holiday : timeDisplay}
                    </p>
                    <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                    <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      {formatHours(workHours)}h ({formatDecimalToHuman(workHours)})
                    </p>
                    {otHours > 0 && (
                      <span className="flex items-center gap-0.5 text-[9px] font-black text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-1 rounded">
                        <Zap className="w-2 h-2" />
                        {formatHours(otHours)}h
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                    <p className="text-xs font-black text-slate-700 dark:text-slate-300">
                        {displayCurrency} {formatMoney(calculateEarnings(entry, eff))}
                    </p>
                    {eff.roundingEnabled && !entry.isHoliday && (
                      <p className="text-[8px] font-bold text-indigo-500 uppercase tracking-tighter opacity-70 group-hover/entry:opacity-100 transition-opacity">Payroll</p>
                    )}
                </div>
              </div>
            )})
          ) : (
            <div className="bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
              <Briefcase className="w-10 h-10 text-slate-200 dark:text-slate-800 mx-auto mb-3" />
              <p className="text-slate-400 text-sm font-medium">{t.noEntries}</p>
            </div>
          )}
        </div>
      </div>

      <CalendarDayModal
        dateStr={selectedDateStr}
        entries={entries}
        settings={settings}
        onClose={() => setSelectedDateStr(null)}
        onEdit={onEdit}
        onDelete={onDelete}
        onAddForDate={onAddForDate}
      />
    </div>
  );
};

export default Dashboard;