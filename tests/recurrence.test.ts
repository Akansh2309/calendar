import { describe, expect, it } from 'vitest';
import { expandEventsInRange, layoutDayOccurrences } from '../shared/recurrence';
import { getZonedParts, zonedPartsToUtcDate } from '../shared/dates';
import type { Calendar, CalendarEvent } from '../shared/types';

const cal: Calendar = {
  id: 'cal-1',
  name: 'Work',
  color: '#2563EB',
  description: '',
  isVisible: true,
  isDefault: true,
  source: 'local',
  externalId: null,
  readOnly: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeEvent(overrides: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: 'evt-1',
    calendarId: 'cal-1',
    title: 'Sample',
    description: '',
    location: '',
    url: '',
    startAt: '2026-01-01T09:00:00.000Z',
    endAt: '2026-01-01T10:00:00.000Z',
    allDay: false,
    timezone: 'UTC',
    color: null,
    status: 'confirmed',
    externalUid: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    recurrenceRule: null,
    exceptions: [],
    reminders: [],
    ...overrides,
  };
}

describe('Recurrence Engine', () => {
  it('handles monthly recurrence across month-end boundaries and leap years (Jan 31 -> Feb 28/29 -> Mar 31)', () => {
    const ev = makeEvent({
      startAt: '2024-01-31T10:00:00.000Z',
      endAt: '2024-01-31T11:00:00.000Z',
      recurrenceRule: {
        id: 'r-1',
        eventId: 'evt-1',
        frequency: 'monthly',
        interval: 1,
        weekdays: [],
        monthDay: 31,
        endType: 'count',
        untilDate: null,
        count: 4,
      },
    });

    const occs = expandEventsInRange([ev], [cal], '2024-01-01T00:00:00.000Z', '2024-06-01T00:00:00.000Z');
    expect(occs.map((o) => o.startAt.slice(0, 10))).toEqual([
      '2024-01-31',
      '2024-02-29', // 2024 is a leap year
      '2024-03-31', // anchor day 31 preserved
      '2024-04-30',
    ]);
  });

  it('handles yearly recurrence on Feb 29 across leap and non-leap years', () => {
    const ev = makeEvent({
      startAt: '2024-02-29T12:00:00.000Z',
      endAt: '2024-02-29T13:00:00.000Z',
      recurrenceRule: {
        id: 'r-leap',
        eventId: 'evt-1',
        frequency: 'yearly',
        interval: 1,
        weekdays: [],
        monthDay: null,
        endType: 'count',
        untilDate: null,
        count: 5,
      },
    });

    const occs = expandEventsInRange([ev], [cal], '2024-01-01T00:00:00.000Z', '2029-01-01T00:00:00.000Z');
    expect(occs.map((o) => o.startAt.slice(0, 10))).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('preserves local wall-clock time across America/New_York DST spring-forward transition', () => {
    // 2026-03-08 is US DST spring forward (02:00 -> 03:00)
    const startUtc = zonedPartsToUtcDate(
      { year: 2026, month: 3, day: 7, hour: 9, minute: 0, second: 0 },
      'America/New_York',
    );
    const endUtc = new Date(startUtc.getTime() + 3600_000);
    const ev = makeEvent({
      timezone: 'America/New_York',
      startAt: startUtc.toISOString(),
      endAt: endUtc.toISOString(),
      recurrenceRule: {
        id: 'r-dst',
        eventId: 'evt-1',
        frequency: 'daily',
        interval: 1,
        weekdays: [],
        monthDay: null,
        endType: 'count',
        untilDate: null,
        count: 3,
      },
    });

    const occs = expandEventsInRange([ev], [cal], '2026-03-06T00:00:00.000Z', '2026-03-11T00:00:00.000Z');
    expect(occs).toHaveLength(3);
    for (const occ of occs) {
      const p = getZonedParts(occ.startAt, 'America/New_York');
      expect(p.hour).toBe(9);
      expect(p.minute).toBe(0);
    }
    // Before DST: UTC-5 -> 14:00Z; After DST: UTC-4 -> 13:00Z
    expect(occs[0].startAt).toBe('2026-03-07T14:00:00.000Z');
    expect(occs[1].startAt).toBe('2026-03-08T13:00:00.000Z');
    expect(occs[2].startAt).toBe('2026-03-09T13:00:00.000Z');
  });

  it('respects skip and override exceptions cleanly', () => {
    const ev = makeEvent({
      startAt: '2026-05-01T09:00:00.000Z',
      endAt: '2026-05-01T10:00:00.000Z',
      recurrenceRule: {
        id: 'r-ex',
        eventId: 'evt-1',
        frequency: 'daily',
        interval: 1,
        weekdays: [],
        monthDay: null,
        endType: 'count',
        untilDate: null,
        count: 4,
      },
      exceptions: [
        {
          id: 'ex-1',
          eventId: 'evt-1',
          occurrenceKey: '2026-05-02T09:00:00.000Z',
          exceptionType: 'skip',
          overrideTitle: null,
          overrideDescription: null,
          overrideLocation: null,
          overrideUrl: null,
          overrideStartAt: null,
          overrideEndAt: null,
          overrideAllDay: null,
          overrideColor: null,
          overrideCalendarId: null,
          createdAt: '2026-05-01T00:00:00.000Z',
        },
        {
          id: 'ex-2',
          eventId: 'evt-1',
          occurrenceKey: '2026-05-03T09:00:00.000Z',
          exceptionType: 'override',
          overrideTitle: 'Moved Meeting',
          overrideDescription: null,
          overrideLocation: 'Room B',
          overrideUrl: null,
          overrideStartAt: '2026-05-03T11:00:00.000Z',
          overrideEndAt: '2026-05-03T12:00:00.000Z',
          overrideAllDay: null,
          overrideColor: null,
          overrideCalendarId: null,
          createdAt: '2026-05-01T00:00:00.000Z',
        },
      ],
    });

    const occs = expandEventsInRange([ev], [cal], '2026-05-01T00:00:00.000Z', '2026-05-10T00:00:00.000Z');
    expect(occs).toHaveLength(3);
    expect(occs.map((o) => o.startAt.slice(0, 13))).toEqual([
      '2026-05-01T09',
      '2026-05-03T11',
      '2026-05-04T09',
    ]);
    expect(occs[1].title).toBe('Moved Meeting');
    expect(occs[1].isException).toBe(true);
  });

  it('assigns non-overlapping columns for concurrent events', () => {
    const e1 = makeEvent({ id: 'e1', startAt: '2026-06-01T09:00:00.000Z', endAt: '2026-06-01T10:30:00.000Z' });
    const e2 = makeEvent({ id: 'e2', startAt: '2026-06-01T09:30:00.000Z', endAt: '2026-06-01T11:00:00.000Z' });
    const e3 = makeEvent({ id: 'e3', startAt: '2026-06-01T12:00:00.000Z', endAt: '2026-06-01T13:00:00.000Z' });

    const occs = expandEventsInRange([e1, e2, e3], [cal], '2026-06-01T00:00:00.000Z', '2026-06-01T23:59:59.000Z');
    const laid = layoutDayOccurrences(occs, '2026-06-01', 'UTC');
    expect(laid).toHaveLength(3);
    expect(laid[0].totalColumns).toBe(2);
    expect(laid[1].totalColumns).toBe(2);
    expect(laid[0].column).not.toBe(laid[1].column);
    expect(laid[2].totalColumns).toBe(1);
    expect(laid[2].column).toBe(0);
  });
});
