export interface TimeEntry {
  id: string;
  companyId?: string;
  date: string;
  startTime: string;
  endTime: string;
  scheduledStartTime?: string; 
  scheduledEndTime?: string;   
  isCustomShift?: boolean;
  lunchStart: string;
  lunchEnd: string;
  notes: string;
  hourlyRate?: number;
  unpaidBreakMinutes?: number; 
  isHoliday: boolean;
  holidayWorked: boolean;
  holidayPay: boolean;
  lunchEnabled: boolean;
}

export type PayFrequency = 'daily' | 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'custom';

export interface Company {
  id: string;
  name: string;
  hourlyRate: number;
  defaultStartTime: string;
  defaultEndTime: string;
  unpaidBreakMinutes: number;
  lunchEnabledDefault: boolean;
  payFrequency?: PayFrequency;
  payPeriodStartDate?: string;
  payPeriodPayDate?: string;
  payDailyOffsetDays?: number;
  payCustomEndDate?: string;
  payCustomRepeat?: boolean;
  roundingEnabled: boolean;
  clockInRoundingMinutes: number;
  clockOutRoundingMinutes: number;
  otEnabled: boolean;
  otThresholdMinutes: number;
  otRateMultiplier: number;
  holidayRateMultiplier: number;
  holidayWorkedRate: number;
  holidayDefaultHours: number;
}

export interface AppSettings {
  defaultStartTime: string;
  defaultEndTime: string;
  unpaidBreakMinutes: number; 
  userName: string;
  currency: string;
  hourlyRate: number;
  holidayRateMultiplier: number;
  holidayWorkedRate: number;
  language: 'en' | 'pt';
  weeklyGoalHours: number;
  theme: 'light' | 'dark';
  holidayDefaultHours: number;
  lunchEnabledDefault: boolean;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY';
  timeFormat: '24h' | '12h';
  roundingEnabled: boolean;
  clockInRoundingMinutes: number;
  clockOutRoundingMinutes: number;
  otEnabled: boolean;
  otThresholdMinutes: number;
  otRateMultiplier: number;
  payFrequency?: PayFrequency;
  payPeriodStartDate?: string;
  payPeriodPayDate?: string;
  payDailyOffsetDays?: number;
  payCustomEndDate?: string;
  payCustomRepeat?: boolean;
  companies?: Company[];
  defaultCompanyId?: string;
}

export type ViewType = 'dashboard' | 'history' | 'stats' | 'settings';