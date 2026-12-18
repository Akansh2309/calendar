import type { DateFormatOption, TimeFormatOption } from './types';

export interface ZonedDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  weekday: number; // 0=Sun..6=Sat
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getLocalTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function getZonedParts(dateInput: Date | string, timeZone: string): ZonedDateParts {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = getPartsFormatter(tz).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAY_MAP[map.weekday] ?? 0,
  };
}

/**
 * Converts wall-clock components in an IANA timezone to a UTC Date.
 * Uses iterative offset refinement so DST spring-forward / fall-back transitions resolve accurately.
 */
export function zonedPartsToUtcDate(
  parts: Pick<ZonedDateParts, 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second'>,
  timeZone: string,
): Date {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const targetUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0,
  );

  let guess = targetUtcMs;
  for (let i = 0; i < 3; i += 1) {
    const actual = getZonedParts(new Date(guess), tz);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      0,
    );
    const diff = targetUtcMs - actualAsUtcMs;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function addDaysToYmd(ymd: string, deltaDays: number): string {
  const { year, month, day } = parseYmd(ymd);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function compareYmd(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function ymdFromDateInTz(dateInput: Date | string, timeZone: string): string {
  const p = getZonedParts(dateInput, timeZone);
  return formatYmd(p.year, p.month, p.day);
}

export function weekdayFromYmd(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getStartOfWeekYmd(ymd: string, firstDayOfWeek: 0 | 1 | 6): string {
  const wd = weekdayFromYmd(ymd);
  const diff = (wd - firstDayOfWeek + 7) % 7;
  return addDaysToYmd(ymd, -diff);
}

export function getMonthGridYmds(year: number, month1To12: number, firstDayOfWeek: 0 | 1 | 6): string[] {
  const firstOfMonth = formatYmd(year, month1To12, 1);
  const gridStart = getStartOfWeekYmd(firstOfMonth, firstDayOfWeek);
  const cells: string[] = [];
  for (let i = 0; i < 42; i += 1) {
    cells.push(addDaysToYmd(gridStart, i));
  }
  return cells;
}

export function getIsoWeekNumber(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatYmdByPreference(ymd: string, dateFormat: DateFormatOption): string {
  const { year, month, day } = parseYmd(ymd);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  switch (dateFormat) {
    case 'dd/MM/yyyy':
      return `${dd}/${mm}/${year}`;
    case 'MM/dd/yyyy':
      return `${mm}/${dd}/${year}`;
    case 'yyyy-MM-dd':
      return `${year}-${mm}-${dd}`;
    case 'MMM d, yyyy':
    default:
      return `${MONTH_SHORT[month - 1]} ${day}, ${year}`;
  }
}

export function formatTimeFromParts(hour: number, minute: number, timeFormat: TimeFormatOption): string {
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatDateTimeInTz(
  iso: string,
  timeZone: string,
  dateFormat: DateFormatOption,
  timeFormat: TimeFormatOption,
): string {
  const p = getZonedParts(iso, timeZone);
  return `${formatYmdByPreference(formatYmd(p.year, p.month, p.day), dateFormat)} · ${formatTimeFromParts(p.hour, p.minute, timeFormat)}`;
}

export function formatMonthYear(year: number, month1To12: number): string {
  return `${MONTH_LONG[month1To12 - 1]} ${year}`;
}

export function formatWeekdayShort(weekday: number): string {
  return WEEKDAY_SHORT[((weekday % 7) + 7) % 7];
}

export function formatWeekdayLong(weekday: number): string {
  return WEEKDAY_LONG[((weekday % 7) + 7) % 7];
}

export function formatHourLabel(hour: number, timeFormat: TimeFormatOption): string {
  if (timeFormat === '24h') {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function getCommonTimezones(): string[] {
  const local = getLocalTimeZone();
  const base = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];
  return base.includes(local) ? base : [local, ...base];
}
