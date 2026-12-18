import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EkaDatabase } from '../electron/db/database';
import { expandEventsInRange } from '../shared/recurrence';

describe('EkaDatabase (SQLite persistence, migrations, CRUD & backup)', () => {
  let tempDir: string;
  let dbPath: string;
  let db: EkaDatabase;

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'eka-db-test-'));
    dbPath = path.join(tempDir, 'eka.sqlite');
    db = new EkaDatabase(dbPath);
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('applies migrations idempotently and seeds default calendars + preferences', () => {
    expect(db.getAppliedMigrations().length).toBeGreaterThanOrEqual(1);
    expect(db.listCalendars().length).toBe(3);

    // Reopen same file -> must not duplicate calendars or fail migrations
    db.close();
    db = new EkaDatabase(dbPath);
    expect(db.listCalendars().length).toBe(3);
    expect(db.getPreferences().defaultCalendarId).toBe('cal-personal');
  });

  it('validates inputs and persists events across DB restart', () => {
    expect(() =>
      db.createEvent({
        calendarId: 'cal-personal',
        title: 'Bad Event',
        startAt: '2026-12-20T12:00:00.000Z',
        endAt: '2026-12-20T10:00:00.000Z',
      }),
    ).toThrow(/End time cannot be before start time/);

    const created = db.createEvent({
      calendarId: 'cal-personal',
      title: 'Release Sync',
      location: 'Room 1',
      startAt: '2026-12-20T09:00:00.000Z',
      endAt: '2026-12-20T10:00:00.000Z',
      timezone: 'UTC',
      reminders: [{ offsetMinutes: 15, enabled: true }],
    });

    db.close();
    db = new EkaDatabase(dbPath);
    const reloaded = db.getEventById(created.id);
    expect(reloaded?.title).toBe('Release Sync');
    expect(reloaded?.reminders[0].offsetMinutes).toBe(15);
  });

  it('supports recurring series edits: this occurrence, this & following split, and skip delete', () => {
    const series = db.createEvent({
      calendarId: 'cal-work',
      title: 'Daily Standup',
      startAt: '2026-12-01T09:00:00.000Z',
      endAt: '2026-12-01T09:30:00.000Z',
      timezone: 'UTC',
      recurrenceRule: {
        frequency: 'daily',
        interval: 1,
        weekdays: [],
        monthDay: null,
        endType: 'count',
        untilDate: null,
        count: 5,
      },
    });

    // 1. Edit only Dec 2 occurrence
    db.updateEvent(
      series.id,
      {
        calendarId: 'cal-work',
        title: 'Extended Standup',
        startAt: '2026-12-02T10:00:00.000Z',
        endAt: '2026-12-02T11:00:00.000Z',
        timezone: 'UTC',
      },
      'this',
      '2026-12-02T09:00:00.000Z',
    );

    // 2. Skip Dec 3 occurrence
    db.deleteEvent(series.id, 'this', '2026-12-03T09:00:00.000Z');

    // 3. Split this & following starting Dec 4
    db.updateEvent(
      series.id,
      {
        calendarId: 'cal-work',
        title: 'Afternoon Standup',
        startAt: '2026-12-04T15:00:00.000Z',
        endAt: '2026-12-04T15:30:00.000Z',
        timezone: 'UTC',
        recurrenceRule: {
          frequency: 'daily',
          interval: 1,
          weekdays: [],
          monthDay: null,
          endType: 'count',
          untilDate: null,
          count: 2,
        },
      },
      'this_and_following',
      '2026-12-04T09:00:00.000Z',
    );

    const occs = expandEventsInRange(
      db.listEvents(),
      db.listCalendars(),
      '2026-12-01T00:00:00.000Z',
      '2026-12-10T00:00:00.000Z',
    );

    expect(occs.map((o) => `${o.startAt.slice(0, 13)}:${o.title}`)).toEqual([
      '2026-12-01T09:Daily Standup',
      '2026-12-02T10:Extended Standup',
      '2026-12-04T15:Afternoon Standup',
      '2026-12-05T15:Afternoon Standup',
    ]);
  });

  it('persists tasks, notes, search results, notification deduplication, and backup/restore', () => {
    const ev = db.createEvent({
      calendarId: 'cal-personal',
      title: 'Architecture Review',
      startAt: '2026-12-20T14:00:00.000Z',
      endAt: '2026-12-20T15:00:00.000Z',
      timezone: 'UTC',
    });

    const task = db.createTask({
      title: 'Prepare architecture slides',
      dueDate: '2026-12-20',
      priority: 'high',
      linkedEventId: ev.id,
    });

    const note = db.createNote({
      title: 'Slide outline',
      body: 'Cover SQLite and EventKit safety',
      linkedEventId: ev.id,
      linkedTaskId: task.id,
    });

    // Complete & reopen task
    const completed = db.updateTask(task.id, { status: 'completed' });
    expect(completed.completedAt).not.toBeNull();
    const reopened = db.updateTask(task.id, { status: 'not_started' });
    expect(reopened.completedAt).toBeNull();

    // Global search
    const hits = db.searchAll('architecture');
    expect(hits.some((h) => h.kind === 'event' && h.id === ev.id)).toBe(true);
    expect(hits.some((h) => h.kind === 'task' && h.id === task.id)).toBe(true);

    const noteHits = db.searchAll('EventKit');
    expect(noteHits.some((h) => h.kind === 'note' && h.id === note.id)).toBe(true);

    // Notification deduplication
    const first = db.recordNotificationDelivery({
      targetType: 'event',
      targetId: ev.id,
      occurrenceKey: ev.startAt,
      title: ev.title,
      body: 'In 15 min',
      fireAt: '2026-12-20T13:45:00.000Z',
      status: 'delivered',
    });
    const dup = db.recordNotificationDelivery({
      targetType: 'event',
      targetId: ev.id,
      occurrenceKey: ev.startAt,
      title: ev.title,
      body: 'In 15 min',
      fireAt: '2026-12-20T13:45:00.000Z',
      status: 'delivered',
    });
    expect(first).not.toBeNull();
    expect(dup).toBeNull();

    // Backup & full replace restore
    const bundle = db.exportBackupBundle();
    db.deleteEvent(ev.id, 'entire_series');
    db.deleteNote(note.id);
    expect(db.listEvents()).toHaveLength(0);
    expect(db.listNotes()).toHaveLength(0);

    const restored = db.restoreBackupBundle(bundle, 'replace');
    expect(restored.restoredCount).toBeGreaterThanOrEqual(6);
    expect(db.listEvents()).toHaveLength(1);
    expect(db.listTasks()).toHaveLength(1);
    expect(db.listNotes()).toHaveLength(1);
  });
});
