import React, { useState } from 'react';
import { AppSettings, Company, TimeEntry } from '../types';
import { calculateWorkHours, calculateEarnings, formatMoney } from '../utils/timeUtils';
import { createBlankCompany, getCompanies, getDefaultCompany, getEntrySettings } from '../utils/companyUtils';
import { translations } from '../utils/translations';
import CompanySettingsView from './CompanySettingsView';
import {
  Upload,
  FileJson,
  FileSpreadsheet,
  Zap,
  User,
  Building2,
  Plus,
  Star,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
} from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  entries: TimeEntry[];
  onUpdate: (settings: AppSettings) => void;
  onImport: (data: { entries: TimeEntry[]; settings: AppSettings; companies?: Company[] }) => void;
}

const CollapsibleSection: React.FC<{
  id: string;
  title: string;
  icon: any;
  isOpen: boolean;
  onToggle: () => void;
  themeColor?: 'indigo' | 'violet' | 'amber' | 'emerald' | 'blue';
  children: React.ReactNode;
}> = ({
  title,
  icon: Icon,
  isOpen,
  onToggle,
  themeColor = 'indigo',
  children,
}) => {
  const colorMap = {
    indigo: { text: 'text-indigo-600', bg: 'bg-indigo-50 dark:bg-indigo-900/30', border: 'border-indigo-100 dark:border-indigo-900/40' },
    violet: { text: 'text-violet-600', bg: 'bg-violet-50 dark:bg-violet-900/30', border: 'border-violet-100 dark:border-violet-900/40' },
    amber: { text: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-900/30', border: 'border-amber-100 dark:border-amber-900/40' },
    emerald: { text: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-900/30', border: 'border-emerald-100 dark:border-emerald-900/40' },
    blue: { text: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/30', border: 'border-blue-100 dark:border-blue-900/40' },
  };

  const colors = colorMap[themeColor] || colorMap.indigo;

  return (
    <section className="space-y-3">
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex items-center justify-between px-3 py-2 group active:opacity-70 transition-all rounded-2xl ${isOpen ? `${colors.bg} ${colors.border} border shadow-sm` : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
      >
        <h3 className={`text-[10px] font-bold uppercase tracking-[0.2em] flex items-center gap-2 text-left transition-colors ${isOpen ? colors.text : 'text-slate-400 dark:text-slate-500'}`}>
          <Icon className={`w-3.5 h-3.5 ${isOpen ? colors.text : 'text-slate-400'}`} />
          {title}
        </h3>
        <div className={`p-1 rounded-full transition-all ${isOpen ? colors.text : 'text-slate-300'}`}>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      <div className={`transition-all duration-300 overflow-hidden ${isOpen ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'}`}>
        <div className={`bg-white dark:bg-slate-900 rounded-[32px] border ${isOpen ? colors.border : 'border-slate-100 dark:border-slate-800'} p-6 shadow-sm mb-4`}>
          {children}
        </div>
      </div>
    </section>
  );
};

const SettingsView: React.FC<SettingsViewProps> = ({ settings, entries, onUpdate, onImport }) => {
  const t = translations[settings.language] || translations.en;
  const displayCurrency = (settings.currency || '').toUpperCase();
  const companies = getCompanies(settings);
  const defaultCompany = getDefaultCompany(settings);

  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [draftCompany, setDraftCompany] = useState<Company | null>(null);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    companies: true,
    general: true,
  });

  const entryCountByCompany = React.useMemo(() => {
    const map: Record<string, number> = {};
    entries.forEach((e) => {
      const cid = e.companyId || defaultCompany.id;
      map[cid] = (map[cid] || 0) + 1;
    });
    return map;
  }, [entries, defaultCompany.id]);

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const handleSetDefaultCompany = (companyId: string) => {
    onUpdate({
      ...settings,
      companies,
      defaultCompanyId: companyId,
    });
  };

  const handleUpdateCompany = (updated: Company) => {
    const nextCompanies = companies.map((c) => (c.id === updated.id ? updated : c));
    onUpdate({
      ...settings,
      companies: nextCompanies,
      defaultCompanyId: defaultCompany.id,
    });
  };

  const handleSaveNewCompany = (created: Company) => {
    const nextCompanies = [...companies, created];
    onUpdate({
      ...settings,
      companies: nextCompanies,
      defaultCompanyId: defaultCompany.id,
    });
    setDraftCompany(null);
  };

  const handleDeleteCompany = (companyId: string) => {
    if ((entryCountByCompany[companyId] || 0) > 0 || companies.length <= 1) {
      return;
    }
    const nextCompanies = companies.filter((c) => c.id !== companyId);
    const nextDefaultId =
      defaultCompany.id === companyId ? nextCompanies[0].id : defaultCompany.id;
    onUpdate({
      ...settings,
      companies: nextCompanies,
      defaultCompanyId: nextDefaultId,
    });
    setEditingCompanyId(null);
  };

  const exportData = () => {
    const data = {
      entries,
      settings,
      companies,
      exportDate: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timepulse-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const headers = ['Date', 'Start Time', 'End Time', 'Lunch Start', 'Lunch End', 'Total Hours', 'Rate', 'Earnings', 'Notes', 'Holiday'];
    const rows = entries.map((e) => {
      const eff = getEntrySettings(e, settings);
      const hours = calculateWorkHours(e, eff, true);
      const rate = Number(e.hourlyRate ?? eff.hourlyRate) || 0;
      const earnings = calculateEarnings(e, eff);
      const escapedNotes = `"${(e.notes || '').replace(/"/g, '""')}"`;
      return [e.date, e.startTime, e.endTime, e.lunchStart, e.lunchEnd, hours.toFixed(2), rate.toFixed(2), earnings.toFixed(2), escapedNotes, e.isHoliday].join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timepulse-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.entries && data.settings) {
          onImport(data);
          alert(t.backupRestored);
        } else {
          alert(t.invalidBackup);
        }
      } catch {
        alert(t.invalidBackup);
      }
    };
    reader.readAsText(file);
  };

  if (draftCompany) {
    return (
      <CompanySettingsView
        company={draftCompany}
        settings={settings}
        isNew
        isDefault={false}
        entryCount={0}
        totalCompanies={companies.length}
        onChange={setDraftCompany}
        onSaveNew={handleSaveNewCompany}
        onSetDefault={() => {}}
        onDelete={() => {}}
        onBack={() => setDraftCompany(null)}
      />
    );
  }

  if (editingCompanyId) {
    const activeCompany = companies.find((c) => c.id === editingCompanyId);
    if (activeCompany) {
      return (
        <CompanySettingsView
          company={activeCompany}
          settings={settings}
          isNew={false}
          isDefault={activeCompany.id === defaultCompany.id}
          entryCount={entryCountByCompany[activeCompany.id] || 0}
          totalCompanies={companies.length}
          onChange={handleUpdateCompany}
          onSetDefault={() => handleSetDefaultCompany(activeCompany.id)}
          onDelete={() => handleDeleteCompany(activeCompany.id)}
          onBack={() => setEditingCompanyId(null)}
        />
      );
    }
  }

  return (
    <div className="p-6 space-y-6 pb-24">
      <div className="mb-2">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">{t.setup}</h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm italic">{t.customize}</p>
      </div>

      {/* Companies Section */}
      <CollapsibleSection
        id="companies"
        title={t.companies}
        icon={Building2}
        themeColor="blue"
        isOpen={expandedSections.companies}
        onToggle={() => toggleSection('companies')}
      >
        <div className="space-y-3">
          {companies.map((company) => {
            const isDef = company.id === defaultCompany.id;
            const count = entryCountByCompany[company.id] || 0;
            return (
              <div
                key={company.id}
                role="button"
                tabIndex={0}
                onClick={() => setEditingCompanyId(company.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEditingCompanyId(company.id);
                  }
                }}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 transition-all cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSetDefaultCompany(company.id);
                    }}
                    title={isDef ? t.defaultCompany : t.setAsDefault}
                    aria-label={isDef ? t.defaultCompany : t.setAsDefault}
                    className={`p-2 rounded-xl transition-all flex-shrink-0 ${
                      isDef
                        ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-500'
                        : 'bg-white dark:bg-slate-800 text-slate-300 dark:text-slate-600 hover:text-amber-400'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isDef ? 'fill-amber-500 text-amber-500' : ''}`} />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                        {company.name}
                      </p>
                      {isDef && (
                        <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex-shrink-0">
                          {t.defaultCompany}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mt-0.5">
                      {displayCurrency} {formatMoney(company.hourlyRate)}/h · {count}{' '}
                      {count === 1 ? t.entriesCountSingular : t.entriesCountPlural}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setDraftCompany(createBlankCompany(settings.language))}
            className="w-full py-3.5 px-4 rounded-2xl bg-blue-50 dark:bg-blue-900/20 border border-dashed border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center gap-2 hover:bg-blue-100/70 dark:hover:bg-blue-900/30 active:scale-[0.98] transition-all"
          >
            <Plus className="w-4 h-4" />
            {t.addCompany}
          </button>
        </div>
      </CollapsibleSection>

      {/* General Setup */}
      <CollapsibleSection
        id="general"
        title={t.generalSettings}
        icon={User}
        themeColor="indigo"
        isOpen={expandedSections.general}
        onToggle={() => toggleSection('general')}
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Your Name</label>
            <input
              type="text"
              className="w-full bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-indigo-500 font-medium text-slate-800 dark:text-slate-100 transition-all"
              value={settings.userName}
              onChange={(e) => onUpdate({ ...settings, userName: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.language}</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, language: 'en' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${settings.language === 'en' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border border-slate-100 dark:border-slate-700'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, language: 'pt' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${settings.language === 'pt' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border border-slate-100 dark:border-slate-700'}`}
                >
                  PT
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.themeLabel}</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, theme: 'light' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${settings.theme === 'light' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border border-slate-100 dark:border-slate-700'}`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  {t.lightMode}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, theme: 'dark' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${settings.theme === 'dark' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border border-slate-100 dark:border-slate-700'}`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  {t.darkMode}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Time Format</label>
              <div className="flex gap-1 p-1 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, timeFormat: '24h' })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${settings.timeFormat === '24h' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400'}`}
                >
                  24H
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, timeFormat: '12h' })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${settings.timeFormat === '12h' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400'}`}
                >
                  12H
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date Format</label>
              <div className="flex gap-1 p-1 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, dateFormat: 'DD/MM/YYYY' })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${settings.dateFormat === 'DD/MM/YYYY' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400'}`}
                >
                  DMY
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ ...settings, dateFormat: 'MM/DD/YYYY' })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${settings.dateFormat === 'MM/DD/YYYY' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400'}`}
                >
                  MDY
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.currencyCode}</label>
              <input
                type="text"
                className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-indigo-500 font-bold text-center text-slate-800 dark:text-slate-100 transition-all"
                value={settings.currency}
                onChange={(e) => onUpdate({ ...settings, currency: e.target.value.toUpperCase() })}
                maxLength={3}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{t.weeklyGoal}</label>
              <input
                type="number"
                className="w-full bg-slate-50 dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:border-indigo-500 font-bold text-slate-800 dark:text-slate-100 transition-all"
                value={settings.weeklyGoalHours}
                onChange={(e) => onUpdate({ ...settings, weeklyGoalHours: parseInt(e.target.value) || 40 })}
              />
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* Backup & Data Storage */}
      <section className="space-y-3">
        <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2 px-2 py-1">
          <Zap className="w-3.5 h-3.5" />
          {t.dataStorage}
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={exportData}
            className="flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 p-6 rounded-[32px] border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition-all active:scale-95"
          >
            <FileJson className="w-6 h-6 text-indigo-600" />
            <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400">{t.exportJson}</span>
          </button>
          <button
            type="button"
            onClick={exportCSV}
            className="flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 p-6 rounded-[32px] border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition-all active:scale-95"
          >
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400">{t.exportCsv}</span>
          </button>
          <label className="col-span-2 flex flex-col items-center justify-center gap-2 bg-indigo-50 dark:bg-indigo-900/20 p-6 rounded-[32px] border-2 border-dashed border-indigo-200 dark:border-indigo-800 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/30 transition-all active:scale-[0.98]">
            <Upload className="w-6 h-6 text-indigo-600" />
            <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">{t.importBackup}</span>
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </section>
    </div>
  );
};

export default SettingsView;