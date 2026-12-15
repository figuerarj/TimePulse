import { AppSettings, Company, TimeEntry } from '../types';

export const DEFAULT_COMPANY_ID = 'company-default';

export const createCompanyFromSettings = (
  settings: AppSettings,
  id: string = DEFAULT_COMPANY_ID,
  name?: string
): Company => ({
  id,
  name: name || (settings.language === 'pt' ? 'Empresa Principal' : 'Main Company'),
  hourlyRate: Number(settings.hourlyRate) || 0,
  defaultStartTime: settings.defaultStartTime || '09:00',
  defaultEndTime: settings.defaultEndTime || '17:00',
  unpaidBreakMinutes: Number(settings.unpaidBreakMinutes) || 0,
  lunchEnabledDefault: Boolean(settings.lunchEnabledDefault),
  payFrequency: settings.payFrequency || 'biweekly',
  payPeriodStartDate: settings.payPeriodStartDate || '',
  payPeriodPayDate: settings.payPeriodPayDate || '',
  payDailyOffsetDays: settings.payDailyOffsetDays,
  payCustomEndDate: settings.payCustomEndDate || '',
  payCustomRepeat: settings.payCustomRepeat,
  roundingEnabled: Boolean(settings.roundingEnabled),
  clockInRoundingMinutes: Number(settings.clockInRoundingMinutes) || 0,
  clockOutRoundingMinutes: Number(settings.clockOutRoundingMinutes) || 0,
  otEnabled: Boolean(settings.otEnabled),
  otThresholdMinutes: Number(settings.otThresholdMinutes) || 0,
  otRateMultiplier: Number(settings.otRateMultiplier) || 1.5,
  holidayRateMultiplier: Number(settings.holidayRateMultiplier) || 2.0,
  holidayWorkedRate: Number(settings.holidayWorkedRate) || 0,
  holidayDefaultHours: Number(settings.holidayDefaultHours) || 8,
});

export const createBlankCompany = (language: 'en' | 'pt' = 'en', id?: string): Company => ({
  id: id || `company-${Date.now()}`,
  name: '',
  hourlyRate: 0,
  defaultStartTime: '09:00',
  defaultEndTime: '17:00',
  unpaidBreakMinutes: 0,
  lunchEnabledDefault: false,
  payFrequency: 'biweekly',
  payPeriodStartDate: '',
  payPeriodPayDate: '',
  payDailyOffsetDays: 0,
  payCustomEndDate: '',
  payCustomRepeat: false,
  roundingEnabled: true,
  clockInRoundingMinutes: 4,
  clockOutRoundingMinutes: 14,
  otEnabled: true,
  otThresholdMinutes: 15,
  otRateMultiplier: 1.5,
  holidayRateMultiplier: 2.0,
  holidayWorkedRate: 0,
  holidayDefaultHours: 8,
});

export const getCompanies = (settings: AppSettings): Company[] => {
  if (Array.isArray(settings.companies) && settings.companies.length > 0) {
    return settings.companies;
  }
  return [createCompanyFromSettings(settings)];
};

export const getDefaultCompany = (settings: AppSettings): Company => {
  const companies = getCompanies(settings);
  if (settings.defaultCompanyId) {
    const found = companies.find((c) => c.id === settings.defaultCompanyId);
    if (found) return found;
  }
  return companies[0];
};

export const getCompanyById = (settings: AppSettings, companyId?: string): Company => {
  const companies = getCompanies(settings);
  if (companyId) {
    const found = companies.find((c) => c.id === companyId);
    if (found) return found;
  }
  return getDefaultCompany(settings);
};

export const applyCompanyToSettings = (settings: AppSettings, company: Company): AppSettings => ({
  ...settings,
  hourlyRate: company.hourlyRate,
  defaultStartTime: company.defaultStartTime,
  defaultEndTime: company.defaultEndTime,
  unpaidBreakMinutes: company.unpaidBreakMinutes,
  lunchEnabledDefault: company.lunchEnabledDefault,
  payFrequency: company.payFrequency,
  payPeriodStartDate: company.payPeriodStartDate,
  payPeriodPayDate: company.payPeriodPayDate,
  payDailyOffsetDays: company.payDailyOffsetDays,
  payCustomEndDate: company.payCustomEndDate,
  payCustomRepeat: company.payCustomRepeat,
  roundingEnabled: company.roundingEnabled,
  clockInRoundingMinutes: company.clockInRoundingMinutes,
  clockOutRoundingMinutes: company.clockOutRoundingMinutes,
  otEnabled: company.otEnabled,
  otThresholdMinutes: company.otThresholdMinutes,
  otRateMultiplier: company.otRateMultiplier,
  holidayRateMultiplier: company.holidayRateMultiplier,
  holidayWorkedRate: company.holidayWorkedRate,
  holidayDefaultHours: company.holidayDefaultHours,
});

export const getEntrySettings = (
  entry: Pick<TimeEntry, 'companyId'>,
  settings: AppSettings
): AppSettings => {
  if (!Array.isArray(settings.companies) || settings.companies.length === 0) {
    return settings;
  }
  const company = getCompanyById(settings, entry.companyId);
  return applyCompanyToSettings(settings, company);
};

export const syncDefaultCompanyFields = (settings: AppSettings): AppSettings => {
  const companies = getCompanies(settings);
  const defaultCompany = getDefaultCompany({ ...settings, companies });
  return {
    ...applyCompanyToSettings(settings, defaultCompany),
    companies,
    defaultCompanyId: defaultCompany.id,
  };
};

export const migrateAppData = (
  rawEntries: TimeEntry[],
  rawSettings: AppSettings,
  importedCompanies?: Company[]
): { entries: TimeEntry[]; settings: AppSettings; migrated: boolean } => {
  let migrated = false;

  const baseCompanies =
    Array.isArray(rawSettings.companies) && rawSettings.companies.length > 0
      ? rawSettings.companies
      : Array.isArray(importedCompanies) && importedCompanies.length > 0
        ? importedCompanies
        : null;

  let companies: Company[];
  if (baseCompanies) {
    companies = baseCompanies.map((c) => ({
      ...createCompanyFromSettings(rawSettings, c.id, c.name),
      ...c,
    }));
  } else {
    companies = [createCompanyFromSettings(rawSettings, DEFAULT_COMPANY_ID)];
    migrated = true;
  }

  const validIds = new Set(companies.map((c) => c.id));
  const defaultCompanyId =
    rawSettings.defaultCompanyId && validIds.has(rawSettings.defaultCompanyId)
      ? rawSettings.defaultCompanyId
      : companies[0].id;

  if (rawSettings.defaultCompanyId !== defaultCompanyId || !Array.isArray(rawSettings.companies)) {
    migrated = true;
  }

  const nextSettings = syncDefaultCompanyFields({
    ...rawSettings,
    companies,
    defaultCompanyId,
  });

  const nextEntries = rawEntries.map((entry) => {
    if (entry.companyId && validIds.has(entry.companyId)) {
      return entry;
    }
    migrated = true;
    return {
      ...entry,
      companyId: defaultCompanyId,
    };
  });

  return {
    entries: nextEntries,
    settings: nextSettings,
    migrated,
  };
};
