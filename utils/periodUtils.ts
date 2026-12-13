export type StatsPeriodType = 'day' | 'week' | 'biweekly' | 'month';

export const WEEK_START_DAY = 0; // 0 = Sunday
export const BIWEEKLY_ANCHOR_DATE = '2026-11-22';

const MS_PER_DAY = 86400000;

export interface PeriodRange {
  start: Date;
  end: Date;
  startStr: string;
  endStr: string;
}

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

export const getPeriodRange = (periodType: StatsPeriodType, pivotDate: Date): PeriodRange => {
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
      const anchor = parseLocalDate(BIWEEKLY_ANCHOR_DATE);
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
  }

  const end = toEndOfLocalDay(endDay);
  return {
    start,
    end,
    startStr: toLocalDateString(start),
    endStr: toLocalDateString(endDay),
  };
};

export const navigatePeriod = (periodType: StatsPeriodType, pivotDate: Date, offset: number): Date => {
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

  if (periodType === 'month') {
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
