import type {
  Calendar,
  CalendarEvent,
  EventException,
  EventOccurrence,
  RecurrenceRule,
} from './types';
import {
  addDaysToYmd,
  compareYmd,
  daysInMonth,
  formatYmd,
  getZonedParts,
  parseYmd,
  zonedPartsToUtcDate,
} from './dates';

const MAX_SAFETY_ITERATIONS = 5000;

function makeOccurrenceKey(startIso: string, allDay: boolean, tz: string): string {
  if (allDay) {
    const p = getZonedParts(startIso, tz);
    return formatYmd(p.year, p.month, p.day);
  }
  return new Date(startIso).toISOString();
}

function buildOccurrence(
  event: CalendarEvent,
  calendarColor: string,
  readOnly: boolean,
  occurrenceStart: Date,
  occurrenceEnd: Date,
  occurrenceKey: string,
  exception?: EventException,
): EventOccurrence {
  const effectiveAllDay = exception?.overrideAllDay ?? event.allDay;
  const startAt = exception?.overrideStartAt ?? occurrenceStart.toISOString();
  const endAt = exception?.overrideEndAt ?? occurrenceEnd.toISOString();
  const color = exception?.overrideColor ?? event.color ?? calendarColor;

  return {
    occurrenceId: `${event.id}::${occurrenceKey}`,
    eventId: event.id,
    occurrenceKey,
    calendarId: exception?.overrideCalendarId ?? event.calendarId,
    title: exception?.overrideTitle ?? event.title,
    description: exception?.overrideDescription ?? event.description,
    location: exception?.overrideLocation ?? event.location,
    url: exception?.overrideUrl ?? event.url,
    startAt,
    endAt,
    allDay: effectiveAllDay,
    timezone: event.timezone,
    color,
    status: event.status,
    isRecurring: Boolean(event.recurrenceRule),
    isException: Boolean(exception),
    readOnly,
    recurrenceRule: event.recurrenceRule,
    reminders: event.reminders,
  };
}

function generateRuleOccurrenceStarts(
  event: CalendarEvent,
  rule: RecurrenceRule,
  rangeEndMs: number,
): Date[] {
  const tz = event.timezone || 'UTC';
  const anchorParts = getZonedParts(event.startAt, tz);
  const anchorYmd = formatYmd(anchorParts.year, anchorParts.month, anchorParts.day);
  const interval = Math.max(1, rule.interval);
  const maxCount = rule.endType === 'count' && rule.count ? rule.count : Infinity;
  const untilYmd = rule.endType === 'until' ? rule.untilDate : null;

  const results: Date[] = [];

  const pushIfAllowed = (candidateDate: Date, candidateYmd: string): boolean => {
    if (untilYmd && compareYmd(candidateYmd, untilYmd) > 0) {
      return false;
    }
    if (results.length >= maxCount) {
      return false;
    }
    if (candidateDate.getTime() > rangeEndMs && rule.endType !== 'count') {
      return false;
    }
    results.push(candidateDate);
    if (results.length >= maxCount) {
      return false;
    }
    if (candidateDate.getTime() > rangeEndMs) {
      return false;
    }
    return true;
  };

  if (rule.frequency === 'daily') {
    for (let step = 0; step < MAX_SAFETY_ITERATIONS; step += 1) {
      const ymd = addDaysToYmd(anchorYmd, step * interval);
      const { year, month, day } = parseYmd(ymd);
      const dt = zonedPartsToUtcDate(
        { year, month, day, hour: anchorParts.hour, minute: anchorParts.minute, second: anchorParts.second },
        tz,
      );
      if (!pushIfAllowed(dt, ymd)) break;
    }
    return results;
  }

  if (rule.frequency === 'weekly') {
    const weekdays = (rule.weekdays.length > 0 ? [...rule.weekdays] : [anchorParts.weekday]).sort((a, b) => a - b);
    const anchorWd = anchorParts.weekday;
    const week0Sunday = addDaysToYmd(anchorYmd, -anchorWd);

    for (let weekIdx = 0; weekIdx < MAX_SAFETY_ITERATIONS; weekIdx += interval) {
      const weekSunday = addDaysToYmd(week0Sunday, weekIdx * 7);
      let stop = false;
      for (const wd of weekdays) {
        const ymd = addDaysToYmd(weekSunday, wd);
        if (compareYmd(ymd, anchorYmd) < 0) continue;
        const { year, month, day } = parseYmd(ymd);
        const dt = zonedPartsToUtcDate(
          { year, month, day, hour: anchorParts.hour, minute: anchorParts.minute, second: anchorParts.second },
          tz,
        );
        if (!pushIfAllowed(dt, ymd)) {
          stop = true;
          break;
        }
      }
      if (stop) break;
    }
    return results;
  }

  if (rule.frequency === 'monthly') {
    const targetDay = rule.monthDay ?? anchorParts.day;
    for (let step = 0; step < MAX_SAFETY_ITERATIONS; step += 1) {
      const totalMonths = (anchorParts.year * 12 + (anchorParts.month - 1)) + step * interval;
      const year = Math.floor(totalMonths / 12);
      const month = (totalMonths % 12) + 1;
      const clampedDay = Math.min(targetDay, daysInMonth(year, month));
      const ymd = formatYmd(year, month, clampedDay);
      if (compareYmd(ymd, anchorYmd) < 0) continue;
      const dt = zonedPartsToUtcDate(
        { year, month, day: clampedDay, hour: anchorParts.hour, minute: anchorParts.minute, second: anchorParts.second },
        tz,
      );
      if (!pushIfAllowed(dt, ymd)) break;
    }
    return results;
  }

  // yearly
  for (let step = 0; step < MAX_SAFETY_ITERATIONS; step += 1) {
    const year = anchorParts.year + step * interval;
    const month = anchorParts.month;
    const clampedDay = Math.min(anchorParts.day, daysInMonth(year, month));
    const ymd = formatYmd(year, month, clampedDay);
    const dt = zonedPartsToUtcDate(
      { year, month, day: clampedDay, hour: anchorParts.hour, minute: anchorParts.minute, second: anchorParts.second },
      tz,
    );
    if (!pushIfAllowed(dt, ymd)) break;
  }
  return results;
}

export function expandEventsInRange(
  events: CalendarEvent[],
  calendars: Calendar[],
  rangeStartIso: string,
  rangeEndIso: string,
  options?: { includeHiddenCalendars?: boolean },
): EventOccurrence[] {
  const calendarMap = new Map<string, Calendar>();
  for (const cal of calendars) {
    calendarMap.set(cal.id, cal);
  }

  const rangeStartMs = Date.parse(rangeStartIso);
  const rangeEndMs = Date.parse(rangeEndIso);
  const occurrences: EventOccurrence[] = [];

  for (const event of events) {
    const cal = calendarMap.get(event.calendarId);
    if (!cal) continue;
    if (!options?.includeHiddenCalendars && !cal.isVisible) continue;

    const baseStartMs = Date.parse(event.startAt);
    const baseEndMs = Date.parse(event.endAt);
    const durationMs = Math.max(0, baseEndMs - baseStartMs);
    const tz = event.timezone || 'UTC';

    const exceptionMap = new Map<string, EventException>();
    for (const ex of event.exceptions) {
      exceptionMap.set(ex.occurrenceKey, ex);
    }

    if (!event.recurrenceRule) {
      const occKey = makeOccurrenceKey(event.startAt, event.allDay, tz);
      const ex = exceptionMap.get(occKey);
      if (ex?.exceptionType === 'skip') continue;

      const occ = buildOccurrence(
        event,
        cal.color,
        cal.readOnly,
        new Date(baseStartMs),
        new Date(baseEndMs),
        occKey,
        ex,
      );
      const s = Date.parse(occ.startAt);
      const e = Date.parse(occ.endAt);
      if (e >= rangeStartMs && s <= rangeEndMs) {
        occurrences.push(occ);
      }
      continue;
    }

    const starts = generateRuleOccurrenceStarts(event, event.recurrenceRule, rangeEndMs);
    for (const occStart of starts) {
      const occEnd = new Date(occStart.getTime() + durationMs);
      const occKey = makeOccurrenceKey(occStart.toISOString(), event.allDay, tz);
      const ex = exceptionMap.get(occKey);
      if (ex?.exceptionType === 'skip') continue;

      const occ = buildOccurrence(event, cal.color, cal.readOnly, occStart, occEnd, occKey, ex);
      const s = Date.parse(occ.startAt);
      const e = Date.parse(occ.endAt);
      if (e >= rangeStartMs && s <= rangeEndMs) {
        occurrences.push(occ);
      }
    }

    // Also include overridden exceptions whose original occurrence might have been outside range
    // or whose overridden time falls inside range.
    for (const ex of event.exceptions) {
      if (ex.exceptionType !== 'override' || !ex.overrideStartAt || !ex.overrideEndAt) continue;
      const alreadyIncluded = occurrences.some(
        (o) => o.eventId === event.id && o.occurrenceKey === ex.occurrenceKey,
      );
      if (alreadyIncluded) continue;
      const s = Date.parse(ex.overrideStartAt);
      const e = Date.parse(ex.overrideEndAt);
      if (e >= rangeStartMs && s <= rangeEndMs) {
        occurrences.push(
          buildOccurrence(
            event,
            cal.color,
            cal.readOnly,
            new Date(ex.overrideStartAt),
            new Date(ex.overrideEndAt),
            ex.occurrenceKey,
            ex,
          ),
        );
      }
    }
  }

  occurrences.sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    return Date.parse(a.startAt) - Date.parse(b.startAt);
  });

  return occurrences;
}

export interface PositionedOccurrence {
  occurrence: EventOccurrence;
  startMinutes: number; // 0..1440 relative to day
  endMinutes: number; // 0..1440 relative to day
  column: number;
  totalColumns: number;
}

/**
 * Computes non-overlapping side-by-side column clusters for timed occurrences on a single day.
 */
export function layoutDayOccurrences(
  occurrences: EventOccurrence[],
  dayYmd: string,
  timeZone: string,
): PositionedOccurrence[] {
  const dayStart = zonedPartsToUtcDate(
    { ...parseYmd(dayYmd), hour: 0, minute: 0, second: 0 },
    timeZone,
  ).getTime();
  const dayEnd = zonedPartsToUtcDate(
    { ...parseYmd(addDaysToYmd(dayYmd, 1)), hour: 0, minute: 0, second: 0 },
    timeZone,
  ).getTime();
  const daySpanMs = Math.max(1, dayEnd - dayStart);

  const items = occurrences
    .filter((o) => !o.allDay)
    .map((o) => {
      const s = Math.max(dayStart, Date.parse(o.startAt));
      const e = Math.min(dayEnd, Date.parse(o.endAt));
      if (e <= dayStart || s >= dayEnd) return null;
      const startMinutes = ((s - dayStart) / daySpanMs) * 1440;
      const endMinutes = Math.max(startMinutes + 20, ((e - dayStart) / daySpanMs) * 1440);
      return {
        occurrence: o,
        startMinutes,
        endMinutes,
        column: 0,
        totalColumns: 1,
      };
    })
    .filter((item): item is PositionedOccurrence => item !== null)
    .sort((a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes);

  // Cluster overlapping intervals
  const clusters: PositionedOccurrence[][] = [];
  let currentCluster: PositionedOccurrence[] = [];
  let clusterEnd = -1;

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMinutes < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  for (const cluster of clusters) {
    const colEnds: number[] = [];
    for (const item of cluster) {
      let placed = -1;
      for (let c = 0; c < colEnds.length; c += 1) {
        if (colEnds[c] <= item.startMinutes) {
          placed = c;
          colEnds[c] = item.endMinutes;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(item.endMinutes);
      }
      item.column = placed;
    }
    const totalColumns = Math.max(1, colEnds.length);
    for (const item of cluster) {
      item.totalColumns = totalColumns;
    }
  }

  return items;
}

export function describeRecurrenceRule(rule: RecurrenceRule | null): string {
  if (!rule) return 'Does not repeat';
  const unitMap: Record<RecurrenceRule['frequency'], [string, string]> = {
    daily: ['day', 'days'],
    weekly: ['week', 'weeks'],
    monthly: ['month', 'months'],
    yearly: ['year', 'years'],
  };
  const [singular, plural] = unitMap[rule.frequency];
  const base = rule.interval === 1 ? `Every ${singular}` : `Every ${rule.interval} ${plural}`;
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wdText =
    rule.frequency === 'weekly' && rule.weekdays.length > 0
      ? ` on ${rule.weekdays.map((d) => weekdayNames[d]).join(', ')}`
      : '';
  const endText =
    rule.endType === 'until' && rule.untilDate
      ? `, until ${rule.untilDate}`
      : rule.endType === 'count' && rule.count
        ? `, ${rule.count} times`
        : '';
  return `${base}${wdText}${endText}`;
}
