import type {
  CalendarEvent,
  IcsPreviewItem,
  RecurrenceFrequency,
  RecurrenceRule,
} from './types';
import { getZonedParts, zonedPartsToUtcDate } from './dates';

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseIcsDateValue(
  rawValue: string,
  params: Record<string, string>,
  fallbackTz: string,
): { iso: string; allDay: boolean } | null {
  const value = rawValue.trim();
  const isDateOnly = params.VALUE === 'DATE' || /^\d{8}$/.test(value);
  if (isDateOnly) {
    const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if (!match) return null;
    const dt = zonedPartsToUtcDate(
      {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3]),
        hour: 0,
        minute: 0,
        second: 0,
      },
      params.TZID || fallbackTz,
    );
    return { iso: dt.toISOString(), allDay: true };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);
  if (!dtMatch) return null;
  const [, y, m, d, hh, mm, ss, zFlag] = dtMatch;
  if (zFlag === 'Z') {
    const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    return { iso: dt.toISOString(), allDay: false };
  }
  const tz = params.TZID || fallbackTz;
  const dt = zonedPartsToUtcDate(
    {
      year: Number(y),
      month: Number(m),
      day: Number(d),
      hour: Number(hh),
      minute: Number(mm),
      second: Number(ss),
    },
    tz,
  );
  return { iso: dt.toISOString(), allDay: false };
}

const ICS_DAY_TO_NUM: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

const NUM_TO_ICS_DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function parseRRuleString(
  rruleRaw: string,
): Omit<RecurrenceRule, 'id' | 'eventId'> | null {
  const parts = rruleRaw.trim().split(';');
  const map: Record<string, string> = {};
  for (const part of parts) {
    const [k, v] = part.split('=');
    if (k && v) map[k.toUpperCase()] = v.toUpperCase();
  }
  const freqMap: Record<string, RecurrenceFrequency> = {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    MONTHLY: 'monthly',
    YEARLY: 'yearly',
  };
  const frequency = freqMap[map.FREQ];
  if (!frequency) return null;

  const interval = Math.max(1, Number.parseInt(map.INTERVAL || '1', 10) || 1);
  const weekdays = map.BYDAY
    ? map.BYDAY.split(',')
        .map((d) => ICS_DAY_TO_NUM[d.slice(-2)])
        .filter((n) => n !== undefined)
    : [];
  const monthDay = map.BYMONTHDAY ? Number.parseInt(map.BYMONTHDAY, 10) || null : null;

  let endType: RecurrenceRule['endType'] = 'never';
  let untilDate: string | null = null;
  let count: number | null = null;
  if (map.COUNT) {
    endType = 'count';
    count = Math.max(1, Number.parseInt(map.COUNT, 10) || 1);
  } else if (map.UNTIL) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(map.UNTIL);
    if (m) {
      endType = 'until';
      untilDate = `${m[1]}-${m[2]}-${m[3]}`;
    }
  }

  return {
    frequency,
    interval,
    weekdays,
    monthDay,
    endType,
    untilDate,
    count,
  };
}

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  description: string;
  location: string;
  url: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  timezone: string;
  rruleText: string | null;
  recurrenceRule: Omit<RecurrenceRule, 'id' | 'eventId'> | null;
  validationError: string | null;
}

export function parseIcsCalendar(rawIcs: string, defaultTimeZone: string): ParsedIcsEvent[] {
  const lines = unfoldIcsLines(rawIcs);
  const parsedEvents: ParsedIcsEvent[] = [];
  let current: Record<string, { value: string; params: Record<string, string> }> | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (trimmed === 'END:VEVENT') {
      if (current) {
        const uid = current.UID?.value || `eka-import-${parsedEvents.length}-${Date.now()}`;
        const title = unescapeIcsText(current.SUMMARY?.value || '').trim();
        const description = unescapeIcsText(current.DESCRIPTION?.value || '');
        const location = unescapeIcsText(current.LOCATION?.value || '');
        const url = current.URL?.value?.trim() || '';
        const tz = current.DTSTART?.params?.TZID || defaultTimeZone;

        const startParsed = current.DTSTART
          ? parseIcsDateValue(current.DTSTART.value, current.DTSTART.params, defaultTimeZone)
          : null;
        const endParsed = current.DTEND
          ? parseIcsDateValue(current.DTEND.value, current.DTEND.params, defaultTimeZone)
          : null;

        let startAt = startParsed?.iso ?? new Date().toISOString();
        let endAt = endParsed?.iso ?? '';
        const allDay = startParsed?.allDay ?? false;

        if (startParsed && !endParsed) {
          endAt = new Date(Date.parse(startAt) + (allDay ? 86400000 : 3600000)).toISOString();
        }
        // In ICS, all-day DTEND is exclusive (e.g., 20261220 -> 20261221 for a 1-day event).
        if (allDay && endAt && Date.parse(endAt) > Date.parse(startAt)) {
          endAt = new Date(Date.parse(endAt) - 1000).toISOString();
        }

        let validationError: string | null = null;
        if (!title) validationError = 'Missing SUMMARY (event title)';
        else if (!startParsed) validationError = 'Invalid or missing DTSTART';
        else if (Date.parse(endAt) < Date.parse(startAt)) validationError = 'DTEND is before DTSTART';

        const rruleText = current.RRULE?.value || null;
        const recurrenceRule = rruleText ? parseRRuleString(rruleText) : null;

        parsedEvents.push({
          uid,
          title: title || 'Untitled Event',
          description,
          location,
          url: /^https?:\/\//i.test(url) ? url : '',
          startAt,
          endAt: endAt || startAt,
          allDay,
          timezone: tz,
          rruleText,
          recurrenceRule,
          validationError,
        });
      }
      current = null;
      continue;
    }
    if (!current || !line.includes(':')) continue;

    const colonIdx = line.indexOf(':');
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const [propNameRaw, ...paramPairs] = left.split(';');
    const propName = propNameRaw.toUpperCase();
    const params: Record<string, string> = {};
    for (const pair of paramPairs) {
      const eq = pair.indexOf('=');
      if (eq > 0) {
        params[pair.slice(0, eq).toUpperCase()] = pair.slice(eq + 1);
      }
    }
    current[propName] = { value, params };
  }

  return parsedEvents;
}

export function buildIcsPreview(
  parsed: ParsedIcsEvent[],
  existingEvents: CalendarEvent[],
): IcsPreviewItem[] {
  const byUid = new Map<string, CalendarEvent>();
  for (const ev of existingEvents) {
    if (ev.externalUid) byUid.set(ev.externalUid, ev);
    byUid.set(ev.id, ev);
  }

  return parsed.map((item) => {
    const existing =
      byUid.get(item.uid) ||
      existingEvents.find(
        (ev) =>
          ev.title.toLowerCase() === item.title.toLowerCase() &&
          Math.abs(Date.parse(ev.startAt) - Date.parse(item.startAt)) < 60_000,
      );
    return {
      uid: item.uid,
      title: item.title,
      startAt: item.startAt,
      endAt: item.endAt,
      allDay: item.allDay,
      location: item.location,
      description: item.description,
      hasRecurrence: Boolean(item.recurrenceRule),
      rruleText: item.rruleText,
      isDuplicate: Boolean(existing),
      existingEventId: existing?.id ?? null,
      validationError: item.validationError,
    };
  });
}

function formatUtcIcsDateTime(iso: string): string {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}

function formatIcsDateOnly(iso: string, tz: string): string {
  const p = getZonedParts(iso, tz);
  return `${String(p.year).padStart(4, '0')}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}`;
}

function serializeRRule(rule: RecurrenceRule): string {
  const parts = [`FREQ=${rule.frequency.toUpperCase()}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.frequency === 'weekly' && rule.weekdays.length > 0) {
    parts.push(`BYDAY=${rule.weekdays.map((d) => NUM_TO_ICS_DAY[d]).join(',')}`);
  }
  if (rule.endType === 'count' && rule.count) {
    parts.push(`COUNT=${rule.count}`);
  } else if (rule.endType === 'until' && rule.untilDate) {
    parts.push(`UNTIL=${rule.untilDate.replace(/-/g, '')}T235959Z`);
  }
  return parts.join(';');
}

export function exportEventsToIcs(events: CalendarEvent[], calendarName = 'Eka Calendar'): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Eka Calendar//Local Desktop//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.externalUid || ev.id}@eka.local`);
    lines.push(`DTSTAMP:${formatUtcIcsDateTime(ev.updatedAt || ev.createdAt)}`);
    if (ev.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(ev.startAt, ev.timezone)}`);
      const nextDayIso = new Date(Date.parse(ev.endAt) + 86400000).toISOString();
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(nextDayIso, ev.timezone)}`);
    } else {
      lines.push(`DTSTART:${formatUtcIcsDateTime(ev.startAt)}`);
      lines.push(`DTEND:${formatUtcIcsDateTime(ev.endAt)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    if (ev.url) lines.push(`URL:${ev.url}`);
    if (ev.recurrenceRule) lines.push(`RRULE:${serializeRRule(ev.recurrenceRule)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
