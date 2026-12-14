import { TimeEntry, AppSettings } from '../types';
import { migrateAppData } from '../utils/companyUtils';

const KEYS = {
  ENTRIES: 'tp_entries',
  SETTINGS: 'tp_settings'
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultStartTime: '09:00',
  defaultEndTime: '17:00',
  unpaidBreakMinutes: 0,
  userName: 'User',
  currency: 'USD',
  hourlyRate: 0,
  holidayRateMultiplier: 2.0,
  holidayWorkedRate: 0,
  language: 'en',
  weeklyGoalHours: 40,
  theme: 'light',
  holidayDefaultHours: 8,
  lunchEnabledDefault: false,
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
  roundingEnabled: true,
  clockInRoundingMinutes: 4,
  clockOutRoundingMinutes: 14,
  otEnabled: true,
  otThresholdMinutes: 15,
  otRateMultiplier: 1.5,
  payFrequency: 'biweekly',
  payPeriodStartDate: '',
  payPeriodPayDate: ''
};

export const storageService = {
  getEntries: (): TimeEntry[] => {
    try {
      const data = localStorage.getItem(KEYS.ENTRIES);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  
  saveEntries: (entries: TimeEntry[]) => {
    localStorage.setItem(KEYS.ENTRIES, JSON.stringify(entries));
  },
  
  getSettings: (): AppSettings => {
    try {
      const data = localStorage.getItem(KEYS.SETTINGS);
      const parsed = data ? JSON.parse(data) : {};
      // Merge to ensure new fields (otEnabled, etc) exist
      return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },
  
  saveSettings: (settings: AppSettings) => {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  },

  loadMigratedData: (): { entries: TimeEntry[]; settings: AppSettings } => {
    const rawEntries = storageService.getEntries();
    const rawSettings = storageService.getSettings();
    const { entries, settings, migrated } = migrateAppData(rawEntries, rawSettings);
    if (migrated) {
      storageService.saveEntries(entries);
      storageService.saveSettings(settings);
    }
    return { entries, settings };
  }
};