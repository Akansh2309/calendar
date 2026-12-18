import { describe, expect, it } from 'vitest';
import { buildIcsPreview, exportEventsToIcs, parseIcsCalendar } from '../shared/ics';
import type { CalendarEvent } from '../shared/types';

describe('ICS Import & Export', () => {
  it('parses folded ICS lines, RRULE, all-day dates, and detects duplicates + validation errors', () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:uid-100',
      'DTSTART:20261220T090000Z',
      'DTEND:20261220T100000Z',
      'SUMMARY:Quarterly Planning\\, Q1',
      'DESCRIPTION:Line one\\nLine two',
      'LOCATION:Boardroom A',
      'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=6',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:uid-holiday',
      'DTSTART;VALUE=DATE:20261225',
      'DTEND;VALUE=DATE:20261226',
      'SUMMARY:Holiday',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:uid-bad',
      'DTSTART:20261222T120000Z',
      'DTEND:20261222T110000Z',
      'SUMMARY:Invalid Backwards Event',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseIcsCalendar(sampleIcs, 'UTC');
    expect(parsed).toHaveLength(3);

    expect(parsed[0].title).toBe('Quarterly Planning, Q1');
    expect(parsed[0].description).toBe('Line one\nLine two');
    expect(parsed[0].recurrenceRule).toEqual({
      frequency: 'weekly',
      interval: 2,
      weekdays: [1, 3],
      monthDay: null,
      endType: 'count',
      untilDate: null,
      count: 6,
    });

    expect(parsed[1].allDay).toBe(true);
    expect(parsed[2].validationError).toContain('DTEND is before DTSTART');

    const existing: CalendarEvent[] = [
      {
        id: 'evt-existing',
        calendarId: 'cal-1',
        title: 'Quarterly Planning, Q1',
        description: '',
        location: '',
        url: '',
        startAt: '2026-12-20T09:00:00.000Z',
        endAt: '2026-12-20T10:00:00.000Z',
        allDay: false,
        timezone: 'UTC',
        color: null,
        status: 'confirmed',
        externalUid: 'uid-100',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        recurrenceRule: null,
        exceptions: [],
        reminders: [],
      },
    ];

    const preview = buildIcsPreview(parsed, existing);
    expect(preview[0].isDuplicate).toBe(true);
    expect(preview[0].existingEventId).toBe('evt-existing');
    expect(preview[1].isDuplicate).toBe(false);
    expect(preview[2].validationError).not.toBeNull();
  });

  it('round-trips exported events cleanly back through parseIcsCalendar', () => {
    const events: CalendarEvent[] = [
      {
        id: 'evt-roundtrip',
        calendarId: 'cal-1',
        title: 'Product Sync',
        description: 'Review milestones',
        location: 'Studio',
        url: 'https://example.com/meet',
        startAt: '2026-12-21T14:00:00.000Z',
        endAt: '2026-12-21T15:00:00.000Z',
        allDay: false,
        timezone: 'UTC',
        color: null,
        status: 'confirmed',
        externalUid: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        recurrenceRule: {
          id: 'r-rt',
          eventId: 'evt-roundtrip',
          frequency: 'daily',
          interval: 1,
          weekdays: [],
          monthDay: null,
          endType: 'count',
          untilDate: null,
          count: 5,
        },
        exceptions: [],
        reminders: [],
      },
    ];

    const ics = exportEventsToIcs(events, 'Eka Test');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=DAILY;COUNT=5');

    const reparsed = parseIcsCalendar(ics, 'UTC');
    expect(reparsed).toHaveLength(1);
    expect(reparsed[0].title).toBe('Product Sync');
    expect(reparsed[0].recurrenceRule?.count).toBe(5);
  });
});
