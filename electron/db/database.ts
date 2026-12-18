import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { MIGRATIONS } from './migrations';
import {
  calendarCreateSchema,
  eventInputSchema,
  noteInputSchema,
  preferencesUpdateSchema,
  taskInputSchema,
  type CalendarCreateInput,
  type EventInput,
  type NoteInput,
  type PreferencesUpdateInput,
  type TaskInput,
} from '../../shared/schemas';
import type {
  BackupPayload,
  Calendar,
  CalendarEvent,
  EventException,
  IntegrationState,
  Note,
  NotificationRecord,
  RecurrenceEditScope,
  RecurrenceRule,
  Reminder,
  SearchResultItem,
  Task,
  UserPreferences,
} from '../../shared/types';
import { addDaysToYmd, ymdFromDateInTz } from '../../shared/dates';

export class EkaDatabase {
  private db: DatabaseSyncType;
  public readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.runMigrations();
    this.seedDefaultsIfEmpty();
  }

  public close(): void {
    this.db.close();
  }

  public transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const res = fn();
      this.db.exec('COMMIT;');
      return res;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors
      }
      throw err;
    }
  }

  public getAppliedMigrations(): Array<{ version: number; name: string; appliedAt: string }> {
    const rows = this.db
      .prepare('SELECT version, name, applied_at FROM _migrations ORDER BY version ASC')
      .all() as Array<{ version: number; name: string; applied_at: string }>;
    return rows.map((r) => ({
      version: Number(r.version),
      name: String(r.name),
      appliedAt: String(r.applied_at),
    }));
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare('SELECT version FROM _migrations').all() as Array<{ version: number }>;
    const applied = new Set(appliedRows.map((r) => Number(r.version)));

    for (const mig of MIGRATIONS) {
      if (applied.has(mig.version)) continue;
      this.transaction(() => {
        this.db.exec(mig.sql);
        this.db
          .prepare('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)')
          .run(mig.version, mig.name, new Date().toISOString());
      });
    }
  }

  private seedDefaultsIfEmpty(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM calendars').get() as { cnt: number };
    const now = new Date().toISOString();

    if (Number(countRow.cnt) === 0) {
      this.transaction(() => {
        const insertCal = this.db.prepare(`
          INSERT INTO calendars (id, name, color, description, is_default, is_visible, source, external_id, read_only, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertCal.run('cal-personal', 'Personal', '#2563EB', 'Personal schedule and life', 1, 1, 'local', null, 0, now, now);
        insertCal.run('cal-work', 'Work', '#6366F1', 'Meetings, focus blocks and deadlines', 0, 1, 'local', null, 0, now, now);
        insertCal.run('cal-focus', 'Focus', '#059669', 'Deep work and routines', 0, 1, 'local', null, 0, now, now);
      });
    }

    const prefRow = this.db.prepare('SELECT value_json FROM preferences WHERE key = ?').get('user_preferences') as
      | { value_json: string }
      | undefined;

    if (!prefRow) {
      const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const defaultPrefs: UserPreferences = {
        appearance: 'system',
        dateFormat: 'MMM d, yyyy',
        timeFormat: '12h',
        firstDayOfWeek: 1,
        timezone: localTz,
        defaultCalendarId: 'cal-personal',
        defaultEventDurationMinutes: 60,
        defaultReminderMinutes: 15,
        notificationsEnabled: true,
        openAtLogin: false,
        macosCalendarSyncEnabled: false,
        showWeekNumbers: false,
      };
      this.db
        .prepare('INSERT INTO preferences (key, value_json, updated_at) VALUES (?, ?, ?)')
        .run('user_preferences', JSON.stringify(defaultPrefs), now);
    }

    const ensureIntegration = this.db.prepare(`
      INSERT OR IGNORE INTO integrations (provider, permission_status, last_sync_at, last_error, selected_calendar_ids_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    ensureIntegration.run('macos_eventkit', 'not_determined', null, null, '[]');
    ensureIntegration.run('macos_notifications', 'not_determined', null, null, '[]');
  }

  // ==================== CALENDARS ====================

  public listCalendars(): Calendar[] {
    const rows = this.db
      .prepare('SELECT * FROM calendars ORDER BY is_default DESC, created_at ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      color: String(r.color),
      description: String(r.description || ''),
      isVisible: Boolean(r.is_visible),
      isDefault: Boolean(r.is_default),
      source: String(r.source) as Calendar['source'],
      externalId: r.external_id ? String(r.external_id) : null,
      readOnly: Boolean(r.read_only),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public createCalendar(
    input: Partial<CalendarCreateInput> & { name: string; color: string },
    externalMeta?: { source: 'local' | 'macos'; externalId: string | null; readOnly: boolean },
  ): Calendar {
    const parsed = calendarCreateSchema.parse(input);
    const id = `cal-${randomUUID()}`;
    const now = new Date().toISOString();

    return this.transaction(() => {
      if (parsed.isDefault) {
        this.db.prepare('UPDATE calendars SET is_default = 0').run();
      }
      this.db
        .prepare(
          `INSERT INTO calendars (id, name, color, description, is_default, is_visible, source, external_id, read_only, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          parsed.name,
          parsed.color,
          parsed.description,
          parsed.isDefault ? 1 : 0,
          parsed.isVisible ? 1 : 0,
          externalMeta?.source ?? 'local',
          externalMeta?.externalId ?? null,
          externalMeta?.readOnly ? 1 : 0,
          now,
          now,
        );
      return this.listCalendars().find((c) => c.id === id)!;
    });
  }

  public updateCalendar(id: string, patch: Partial<CalendarCreateInput>): Calendar {
    const existing = this.listCalendars().find((c) => c.id === id);
    if (!existing) throw new Error(`Calendar "${id}" not found`);

    const merged = calendarCreateSchema.parse({
      name: patch.name ?? existing.name,
      color: patch.color ?? existing.color,
      description: patch.description ?? existing.description,
      isDefault: patch.isDefault ?? existing.isDefault,
      isVisible: patch.isVisible ?? existing.isVisible,
    });
    const now = new Date().toISOString();

    return this.transaction(() => {
      if (merged.isDefault) {
        this.db.prepare('UPDATE calendars SET is_default = 0').run();
      }
      this.db
        .prepare(
          `UPDATE calendars SET name = ?, color = ?, description = ?, is_default = ?, is_visible = ?, updated_at = ? WHERE id = ?`,
        )
        .run(
          merged.name,
          merged.color,
          merged.description,
          merged.isDefault ? 1 : 0,
          merged.isVisible ? 1 : 0,
          now,
          id,
        );
      return this.listCalendars().find((c) => c.id === id)!;
    });
  }

  public deleteCalendar(id: string): void {
    const all = this.listCalendars();
    const localCalendars = all.filter((c) => c.source === 'local');
    const target = all.find((c) => c.id === id);
    if (!target) return;
    if (target.source === 'local' && localCalendars.length <= 1) {
      throw new Error('At least one local calendar must remain in Eka.');
    }

    this.transaction(() => {
      this.db.prepare('DELETE FROM calendars WHERE id = ?').run(id);
      if (target.isDefault) {
        const fallback = all.find((c) => c.id !== id)!;
        this.db.prepare('UPDATE calendars SET is_default = 1 WHERE id = ?').run(fallback.id);
      }
    });
  }

  // ==================== EVENTS & RECURRENCE ====================

  public listEvents(): CalendarEvent[] {
    const eventRows = this.db
      .prepare('SELECT * FROM events ORDER BY start_at ASC')
      .all() as Array<Record<string, unknown>>;
    const ruleRows = this.db.prepare('SELECT * FROM recurrence_rules').all() as Array<Record<string, unknown>>;
    const exRows = this.db.prepare('SELECT * FROM event_exceptions').all() as Array<Record<string, unknown>>;
    const remRows = this.db
      .prepare("SELECT * FROM reminders WHERE target_type = 'event'")
      .all() as Array<Record<string, unknown>>;

    const ruleByEvent = new Map<string, RecurrenceRule>();
    for (const r of ruleRows) {
      ruleByEvent.set(String(r.event_id), {
        id: String(r.id),
        eventId: String(r.event_id),
        frequency: String(r.frequency) as RecurrenceRule['frequency'],
        interval: Number(r.interval),
        weekdays: JSON.parse(String(r.weekdays_json || '[]')) as number[],
        monthDay: r.month_day !== null && r.month_day !== undefined ? Number(r.month_day) : null,
        endType: String(r.end_type) as RecurrenceRule['endType'],
        untilDate: r.until_date ? String(r.until_date) : null,
        count: r.count !== null && r.count !== undefined ? Number(r.count) : null,
      });
    }

    const exByEvent = new Map<string, EventException[]>();
    for (const e of exRows) {
      const eventId = String(e.event_id);
      const list = exByEvent.get(eventId) ?? [];
      list.push({
        id: String(e.id),
        eventId,
        occurrenceKey: String(e.occurrence_key),
        exceptionType: String(e.exception_type) as EventException['exceptionType'],
        overrideTitle: e.override_title !== null && e.override_title !== undefined ? String(e.override_title) : null,
        overrideDescription:
          e.override_description !== null && e.override_description !== undefined
            ? String(e.override_description)
            : null,
        overrideLocation:
          e.override_location !== null && e.override_location !== undefined ? String(e.override_location) : null,
        overrideUrl: e.override_url !== null && e.override_url !== undefined ? String(e.override_url) : null,
        overrideStartAt: e.override_start_at ? String(e.override_start_at) : null,
        overrideEndAt: e.override_end_at ? String(e.override_end_at) : null,
        overrideAllDay:
          e.override_all_day !== null && e.override_all_day !== undefined ? Boolean(e.override_all_day) : null,
        overrideColor: e.override_color ? String(e.override_color) : null,
        overrideCalendarId: e.override_calendar_id ? String(e.override_calendar_id) : null,
        createdAt: String(e.created_at),
      });
      exByEvent.set(eventId, list);
    }

    const remByEvent = new Map<string, Reminder[]>();
    for (const r of remRows) {
      const targetId = String(r.target_id);
      const list = remByEvent.get(targetId) ?? [];
      list.push({
        id: String(r.id),
        targetType: 'event',
        targetId,
        offsetMinutes: Number(r.offset_minutes),
        enabled: Boolean(r.enabled),
      });
      remByEvent.set(targetId, list);
    }

    return eventRows.map((ev) => {
      const id = String(ev.id);
      return {
        id,
        calendarId: String(ev.calendar_id),
        title: String(ev.title),
        description: String(ev.description || ''),
        location: String(ev.location || ''),
        url: String(ev.url || ''),
        startAt: String(ev.start_at),
        endAt: String(ev.end_at),
        allDay: Boolean(ev.all_day),
        timezone: String(ev.timezone),
        color: ev.color ? String(ev.color) : null,
        status: String(ev.status || 'confirmed') as CalendarEvent['status'],
        externalUid: ev.external_uid ? String(ev.external_uid) : null,
        createdAt: String(ev.created_at),
        updatedAt: String(ev.updated_at),
        recurrenceRule: ruleByEvent.get(id) ?? null,
        exceptions: exByEvent.get(id) ?? [],
        reminders: remByEvent.get(id) ?? [],
      };
    });
  }

  public getEventById(id: string): CalendarEvent | null {
    return this.listEvents().find((e) => e.id === id) ?? null;
  }

  public createEvent(input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string }): CalendarEvent {
    const parsed = eventInputSchema.parse(input);
    const id = `evt-${randomUUID()}`;
    const now = new Date().toISOString();

    return this.transaction(() => {
      this.insertEventCore(id, parsed, now, now);
      return this.getEventById(id)!;
    });
  }

  private insertEventCore(id: string, parsed: EventInput, createdAt: string, updatedAt: string): void {
    this.db
      .prepare(
        `INSERT INTO events (
          id, calendar_id, title, description, location, url, start_at, end_at,
          timezone, all_day, color, status, external_uid, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        parsed.calendarId,
        parsed.title,
        parsed.description,
        parsed.location,
        parsed.url,
        parsed.startAt,
        parsed.endAt,
        parsed.timezone,
        parsed.allDay ? 1 : 0,
        parsed.color,
        parsed.status,
        parsed.externalUid ?? null,
        createdAt,
        updatedAt,
      );

    if (parsed.recurrenceRule) {
      const r = parsed.recurrenceRule;
      this.db
        .prepare(
          `INSERT INTO recurrence_rules (id, event_id, frequency, interval, weekdays_json, month_day, end_type, until_date, count)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          `rrule-${randomUUID()}`,
          id,
          r.frequency,
          r.interval,
          JSON.stringify(r.weekdays),
          r.monthDay,
          r.endType,
          r.untilDate,
          r.count,
        );
    }

    for (const rem of parsed.reminders) {
      this.db
        .prepare(
          `INSERT INTO reminders (id, target_type, target_id, offset_minutes, enabled)
           VALUES (?, 'event', ?, ?, ?)`,
        )
        .run(`rem-${randomUUID()}`, id, rem.offsetMinutes, rem.enabled ? 1 : 0);
    }
  }

  public updateEvent(
    id: string,
    input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string },
    scope: RecurrenceEditScope = 'entire_series',
    occurrenceKey?: string,
  ): CalendarEvent {
    const parsed = eventInputSchema.parse(input);
    const existing = this.getEventById(id);
    if (!existing) throw new Error(`Event "${id}" not found`);
    const now = new Date().toISOString();

    return this.transaction(() => {
      if (!existing.recurrenceRule || scope === 'entire_series' || !occurrenceKey) {
        this.db
          .prepare(
            `UPDATE events SET
              calendar_id = ?, title = ?, description = ?, location = ?, url = ?,
              start_at = ?, end_at = ?, timezone = ?, all_day = ?, color = ?, status = ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(
            parsed.calendarId,
            parsed.title,
            parsed.description,
            parsed.location,
            parsed.url,
            parsed.startAt,
            parsed.endAt,
            parsed.timezone,
            parsed.allDay ? 1 : 0,
            parsed.color,
            parsed.status,
            now,
            id,
          );

        this.db.prepare('DELETE FROM recurrence_rules WHERE event_id = ?').run(id);
        if (parsed.recurrenceRule) {
          const r = parsed.recurrenceRule;
          this.db
            .prepare(
              `INSERT INTO recurrence_rules (id, event_id, frequency, interval, weekdays_json, month_day, end_type, until_date, count)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              `rrule-${randomUUID()}`,
              id,
              r.frequency,
              r.interval,
              JSON.stringify(r.weekdays),
              r.monthDay,
              r.endType,
              r.untilDate,
              r.count,
            );
        } else {
          this.db.prepare('DELETE FROM event_exceptions WHERE event_id = ?').run(id);
        }

        this.replaceReminders('event', id, parsed.reminders);
        this.cancelPendingNotificationsForTarget('event', id);
        return this.getEventById(id)!;
      }

      if (scope === 'this') {
        this.db
          .prepare(
            `INSERT INTO event_exceptions (
              id, event_id, occurrence_key, exception_type,
              override_title, override_description, override_location, override_url,
              override_start_at, override_end_at, override_all_day, override_color, override_calendar_id, created_at
            ) VALUES (?, ?, ?, 'override', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(event_id, occurrence_key) DO UPDATE SET
              exception_type = 'override',
              override_title = excluded.override_title,
              override_description = excluded.override_description,
              override_location = excluded.override_location,
              override_url = excluded.override_url,
              override_start_at = excluded.override_start_at,
              override_end_at = excluded.override_end_at,
              override_all_day = excluded.override_all_day,
              override_color = excluded.override_color,
              override_calendar_id = excluded.override_calendar_id`,
          )
          .run(
            `ex-${randomUUID()}`,
            id,
            occurrenceKey,
            parsed.title,
            parsed.description,
            parsed.location,
            parsed.url,
            parsed.startAt,
            parsed.endAt,
            parsed.allDay ? 1 : 0,
            parsed.color,
            parsed.calendarId,
            now,
          );
        this.db.prepare('UPDATE events SET updated_at = ? WHERE id = ?').run(now, id);
        this.cancelPendingNotificationsForTarget('event', id, occurrenceKey);
        return this.getEventById(id)!;
      }

      // this_and_following: split series cleanly
      const anchorYmd = ymdFromDateInTz(existing.startAt, existing.timezone);
      const occYmd = occurrenceKey.length === 10 ? occurrenceKey : ymdFromDateInTz(occurrenceKey, existing.timezone);
      if (occYmd <= anchorYmd) {
        return this.updateEvent(id, input, 'entire_series');
      }

      const dayBeforeSplit = addDaysToYmd(occYmd, -1);
      this.db
        .prepare(`UPDATE recurrence_rules SET end_type = 'until', until_date = ?, count = NULL WHERE event_id = ?`)
        .run(dayBeforeSplit, id);
      this.db
        .prepare('DELETE FROM event_exceptions WHERE event_id = ? AND occurrence_key >= ?')
        .run(id, occurrenceKey);
      this.cancelPendingNotificationsForTarget('event', id);

      const newId = `evt-${randomUUID()}`;
      this.insertEventCore(newId, parsed, now, now);
      return this.getEventById(newId)!;
    });
  }

  public deleteEvent(
    id: string,
    scope: RecurrenceEditScope = 'entire_series',
    occurrenceKey?: string,
  ): void {
    const existing = this.getEventById(id);
    if (!existing) return;
    const now = new Date().toISOString();

    this.transaction(() => {
      if (!existing.recurrenceRule || scope === 'entire_series' || !occurrenceKey) {
        this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
        this.db.prepare("DELETE FROM reminders WHERE target_type = 'event' AND target_id = ?").run(id);
        this.cancelPendingNotificationsForTarget('event', id);
        return;
      }

      if (scope === 'this') {
        this.db
          .prepare(
            `INSERT INTO event_exceptions (id, event_id, occurrence_key, exception_type, created_at)
             VALUES (?, ?, ?, 'skip', ?)
             ON CONFLICT(event_id, occurrence_key) DO UPDATE SET exception_type = 'skip'`,
          )
          .run(`ex-${randomUUID()}`, id, occurrenceKey, now);
        this.cancelPendingNotificationsForTarget('event', id, occurrenceKey);
        return;
      }

      const anchorYmd = ymdFromDateInTz(existing.startAt, existing.timezone);
      const occYmd = occurrenceKey.length === 10 ? occurrenceKey : ymdFromDateInTz(occurrenceKey, existing.timezone);
      if (occYmd <= anchorYmd) {
        this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
        this.db.prepare("DELETE FROM reminders WHERE target_type = 'event' AND target_id = ?").run(id);
        this.cancelPendingNotificationsForTarget('event', id);
        return;
      }

      const dayBefore = addDaysToYmd(occYmd, -1);
      this.db
        .prepare(`UPDATE recurrence_rules SET end_type = 'until', until_date = ?, count = NULL WHERE event_id = ?`)
        .run(dayBefore, id);
      this.db
        .prepare('DELETE FROM event_exceptions WHERE event_id = ? AND occurrence_key >= ?')
        .run(id, occurrenceKey);
      this.cancelPendingNotificationsForTarget('event', id);
    });
  }

  public duplicateEvent(id: string): CalendarEvent {
    const existing = this.getEventById(id);
    if (!existing) throw new Error(`Event "${id}" not found`);

    return this.createEvent({
      calendarId: existing.calendarId,
      title: `${existing.title} (Copy)`,
      description: existing.description,
      location: existing.location,
      url: existing.url,
      startAt: existing.startAt,
      endAt: existing.endAt,
      timezone: existing.timezone,
      allDay: existing.allDay,
      color: existing.color,
      status: existing.status,
      externalUid: null,
      recurrenceRule: existing.recurrenceRule
        ? {
            frequency: existing.recurrenceRule.frequency,
            interval: existing.recurrenceRule.interval,
            weekdays: existing.recurrenceRule.weekdays,
            monthDay: existing.recurrenceRule.monthDay,
            endType: existing.recurrenceRule.endType,
            untilDate: existing.recurrenceRule.untilDate,
            count: existing.recurrenceRule.count,
          }
        : null,
      reminders: existing.reminders.map((r) => ({ offsetMinutes: r.offsetMinutes, enabled: r.enabled })),
    });
  }

  private replaceReminders(
    targetType: 'event' | 'task',
    targetId: string,
    reminders: Array<{ offsetMinutes: number; enabled: boolean }>,
  ): void {
    this.db.prepare('DELETE FROM reminders WHERE target_type = ? AND target_id = ?').run(targetType, targetId);
    const ins = this.db.prepare(
      'INSERT INTO reminders (id, target_type, target_id, offset_minutes, enabled) VALUES (?, ?, ?, ?, ?)',
    );
    for (const rem of reminders) {
      ins.run(`rem-${randomUUID()}`, targetType, targetId, rem.offsetMinutes, rem.enabled ? 1 : 0);
    }
  }

  // ==================== TASKS ====================

  public listTasks(): Task[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM tasks ORDER BY CASE status WHEN 'completed' THEN 1 ELSE 0 END, due_date ASC, created_at DESC",
      )
      .all() as Array<Record<string, unknown>>;
    const remRows = this.db
      .prepare("SELECT * FROM reminders WHERE target_type = 'task'")
      .all() as Array<Record<string, unknown>>;

    const remByTask = new Map<string, Reminder[]>();
    for (const r of remRows) {
      const targetId = String(r.target_id);
      const list = remByTask.get(targetId) ?? [];
      list.push({
        id: String(r.id),
        targetType: 'task',
        targetId,
        offsetMinutes: Number(r.offset_minutes),
        enabled: Boolean(r.enabled),
      });
      remByTask.set(targetId, list);
    }

    return rows.map((r) => {
      const id = String(r.id);
      return {
        id,
        title: String(r.title),
        description: String(r.description || ''),
        dueDate: r.due_date ? String(r.due_date) : null,
        dueTime: r.due_time ? String(r.due_time) : null,
        priority: String(r.priority) as Task['priority'],
        status: String(r.status) as Task['status'],
        category: String(r.category || 'Inbox'),
        linkedEventId: r.linked_event_id ? String(r.linked_event_id) : null,
        reminders: remByTask.get(id) ?? [],
        completedAt: r.completed_at ? String(r.completed_at) : null,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    });
  }

  public createTask(input: Partial<TaskInput> & { title: string }): Task {
    const parsed = taskInputSchema.parse(input);
    const id = `tsk-${randomUUID()}`;
    const now = new Date().toISOString();
    const completedAt = parsed.status === 'completed' ? now : null;

    return this.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO tasks (id, title, description, due_date, due_time, priority, status, category, linked_event_id, completed_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          parsed.title,
          parsed.description,
          parsed.dueDate,
          parsed.dueTime,
          parsed.priority,
          parsed.status,
          parsed.category,
          parsed.linkedEventId,
          completedAt,
          now,
          now,
        );
      this.replaceReminders('task', id, parsed.reminders);
      return this.listTasks().find((t) => t.id === id)!;
    });
  }

  public updateTask(id: string, patch: Partial<TaskInput>): Task {
    const existing = this.listTasks().find((t) => t.id === id);
    if (!existing) throw new Error(`Task "${id}" not found`);

    const merged = taskInputSchema.parse({
      title: patch.title ?? existing.title,
      description: patch.description ?? existing.description,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
      dueTime: patch.dueTime !== undefined ? patch.dueTime : existing.dueTime,
      priority: patch.priority ?? existing.priority,
      status: patch.status ?? existing.status,
      category: patch.category ?? existing.category,
      linkedEventId: patch.linkedEventId !== undefined ? patch.linkedEventId : existing.linkedEventId,
      reminders:
        patch.reminders ??
        existing.reminders.map((r) => ({ offsetMinutes: r.offsetMinutes, enabled: r.enabled })),
    });

    const now = new Date().toISOString();
    const completedAt = merged.status === 'completed' ? existing.completedAt ?? now : null;

    return this.transaction(() => {
      this.db
        .prepare(
          `UPDATE tasks SET
            title = ?, description = ?, due_date = ?, due_time = ?, priority = ?,
            status = ?, category = ?, linked_event_id = ?, completed_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          merged.title,
          merged.description,
          merged.dueDate,
          merged.dueTime,
          merged.priority,
          merged.status,
          merged.category,
          merged.linkedEventId,
          completedAt,
          now,
          id,
        );
      this.replaceReminders('task', id, merged.reminders);
      this.cancelPendingNotificationsForTarget('task', id);
      return this.listTasks().find((t) => t.id === id)!;
    });
  }

  public deleteTask(id: string): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      this.db.prepare("DELETE FROM reminders WHERE target_type = 'task' AND target_id = ?").run(id);
      this.cancelPendingNotificationsForTarget('task', id);
    });
  }

  // ==================== NOTES ====================

  public listNotes(): Note[] {
    const rows = this.db
      .prepare('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      body: String(r.body || ''),
      pinned: Boolean(r.pinned),
      linkedEventId: r.linked_event_id ? String(r.linked_event_id) : null,
      linkedTaskId: r.linked_task_id ? String(r.linked_task_id) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public createNote(input: Partial<NoteInput>): Note {
    const parsed = noteInputSchema.parse(input);
    const id = `note-${randomUUID()}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO notes (id, title, body, pinned, linked_event_id, linked_task_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        parsed.title.trim() || 'Untitled note',
        parsed.body,
        parsed.pinned ? 1 : 0,
        parsed.linkedEventId,
        parsed.linkedTaskId,
        now,
        now,
      );
    return this.listNotes().find((n) => n.id === id)!;
  }

  public updateNote(id: string, patch: Partial<NoteInput>): Note {
    const existing = this.listNotes().find((n) => n.id === id);
    if (!existing) throw new Error(`Note "${id}" not found`);

    const merged = noteInputSchema.parse({
      title: patch.title !== undefined ? patch.title : existing.title,
      body: patch.body !== undefined ? patch.body : existing.body,
      pinned: patch.pinned !== undefined ? patch.pinned : existing.pinned,
      linkedEventId: patch.linkedEventId !== undefined ? patch.linkedEventId : existing.linkedEventId,
      linkedTaskId: patch.linkedTaskId !== undefined ? patch.linkedTaskId : existing.linkedTaskId,
    });
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE notes SET title = ?, body = ?, pinned = ?, linked_event_id = ?, linked_task_id = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        merged.title.trim() || 'Untitled note',
        merged.body,
        merged.pinned ? 1 : 0,
        merged.linkedEventId,
        merged.linkedTaskId,
        now,
        id,
      );
    return this.listNotes().find((n) => n.id === id)!;
  }

  public deleteNote(id: string): void {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  }

  // ==================== PREFERENCES & INTEGRATIONS ====================

  public getPreferences(): UserPreferences {
    const row = this.db.prepare('SELECT value_json FROM preferences WHERE key = ?').get('user_preferences') as
      | { value_json: string }
      | undefined;
    if (!row) {
      this.seedDefaultsIfEmpty();
      return this.getPreferences();
    }
    return JSON.parse(row.value_json) as UserPreferences;
  }

  public updatePreferences(patch: PreferencesUpdateInput): UserPreferences {
    const validPatch = preferencesUpdateSchema.parse(patch);
    const current = this.getPreferences();
    const next: UserPreferences = { ...current, ...validPatch };
    this.db
      .prepare('UPDATE preferences SET value_json = ?, updated_at = ? WHERE key = ?')
      .run(JSON.stringify(next), new Date().toISOString(), 'user_preferences');
    return next;
  }

  public getIntegrations(): Record<'macos_eventkit' | 'macos_notifications', IntegrationState> {
    const rows = this.db.prepare('SELECT * FROM integrations').all() as Array<Record<string, unknown>>;
    const result: Record<'macos_eventkit' | 'macos_notifications', IntegrationState> = {
      macos_eventkit: {
        provider: 'macos_eventkit',
        permissionStatus: 'not_determined',
        lastSyncAt: null,
        lastError: null,
        selectedCalendarIds: [],
      },
      macos_notifications: {
        provider: 'macos_notifications',
        permissionStatus: 'not_determined',
        lastSyncAt: null,
        lastError: null,
        selectedCalendarIds: [],
      },
    };

    for (const r of rows) {
      const provider = String(r.provider) as 'macos_eventkit' | 'macos_notifications';
      if (provider in result) {
        result[provider] = {
          provider,
          permissionStatus: String(r.permission_status) as IntegrationState['permissionStatus'],
          lastSyncAt: r.last_sync_at ? String(r.last_sync_at) : null,
          lastError: r.last_error ? String(r.last_error) : null,
          selectedCalendarIds: JSON.parse(String(r.selected_calendar_ids_json || '[]')) as string[],
        };
      }
    }
    return result;
  }

  public updateIntegration(
    provider: 'macos_eventkit' | 'macos_notifications',
    patch: Partial<Omit<IntegrationState, 'provider'>>,
  ): IntegrationState {
    const current = this.getIntegrations()[provider];
    const next: IntegrationState = { ...current, ...patch };
    this.db
      .prepare(
        `UPDATE integrations SET permission_status = ?, last_sync_at = ?, last_error = ?, selected_calendar_ids_json = ?
         WHERE provider = ?`,
      )
      .run(
        next.permissionStatus,
        next.lastSyncAt,
        next.lastError,
        JSON.stringify(next.selectedCalendarIds),
        provider,
      );
    return next;
  }

  // ==================== NOTIFICATIONS ====================

  public listNotifications(limit = 60): NotificationRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM notification_records ORDER BY fire_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      targetType: String(r.target_type) as 'event' | 'task',
      targetId: String(r.target_id),
      occurrenceKey: String(r.occurrence_key),
      fireAt: String(r.fire_at),
      title: String(r.title),
      body: String(r.body),
      status: String(r.status) as NotificationRecord['status'],
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      readAt: r.read_at ? String(r.read_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  public findNotificationRecord(
    targetType: 'event' | 'task',
    targetId: string,
    occurrenceKey: string,
    fireAt: string,
  ): NotificationRecord | null {
    const r = this.db
      .prepare(
        `SELECT * FROM notification_records
         WHERE target_type = ? AND target_id = ? AND occurrence_key = ? AND fire_at = ?`,
      )
      .get(targetType, targetId, occurrenceKey, fireAt) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      targetType: String(r.target_type) as 'event' | 'task',
      targetId: String(r.target_id),
      occurrenceKey: String(r.occurrence_key),
      fireAt: String(r.fire_at),
      title: String(r.title),
      body: String(r.body),
      status: String(r.status) as NotificationRecord['status'],
      deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
      readAt: r.read_at ? String(r.read_at) : null,
      createdAt: String(r.created_at),
    };
  }

  public recordNotificationDelivery(params: {
    targetType: 'event' | 'task';
    targetId: string;
    occurrenceKey: string;
    title: string;
    body: string;
    fireAt: string;
    status: 'delivered' | 'missed';
  }): NotificationRecord | null {
    const existing = this.findNotificationRecord(
      params.targetType,
      params.targetId,
      params.occurrenceKey,
      params.fireAt,
    );
    if (existing) return null;

    const id = `notif-${randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO notification_records (
          id, target_type, target_id, occurrence_key, fire_at, title, body, status, delivered_at, read_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(
        id,
        params.targetType,
        params.targetId,
        params.occurrenceKey,
        params.fireAt,
        params.title,
        params.body,
        params.status,
        now,
        now,
      );

    return this.findNotificationRecord(
      params.targetType,
      params.targetId,
      params.occurrenceKey,
      params.fireAt,
    );
  }

  public markNotificationRead(id: string): void {
    this.db
      .prepare('UPDATE notification_records SET read_at = ? WHERE id = ? AND read_at IS NULL')
      .run(new Date().toISOString(), id);
  }

  public markAllNotificationsRead(): void {
    this.db
      .prepare('UPDATE notification_records SET read_at = ? WHERE read_at IS NULL')
      .run(new Date().toISOString());
  }

  public dismissNotification(id: string): void {
    this.db
      .prepare("UPDATE notification_records SET status = 'dismissed', read_at = COALESCE(read_at, ?) WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  public clearNotificationHistory(): void {
    this.db.prepare('DELETE FROM notification_records').run();
  }

  public cancelPendingNotificationsForTarget(
    targetType: 'event' | 'task',
    targetId: string,
    occurrenceKey?: string,
  ): void {
    if (occurrenceKey) {
      this.db
        .prepare(
          `UPDATE notification_records SET status = 'cancelled'
           WHERE target_type = ? AND target_id = ? AND occurrence_key = ? AND status = 'pending'`,
        )
        .run(targetType, targetId, occurrenceKey);
    } else {
      this.db
        .prepare(
          `UPDATE notification_records SET status = 'cancelled'
           WHERE target_type = ? AND target_id = ? AND status = 'pending'`,
        )
        .run(targetType, targetId);
    }
  }

  // ==================== SEARCH, BACKUP/RESTORE ====================

  public searchAll(query: string): SearchResultItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const calendars = new Map(this.listCalendars().map((c) => [c.id, c]));
    const results: SearchResultItem[] = [];

    for (const ev of this.listEvents()) {
      const matchedField = ev.title.toLowerCase().includes(q)
        ? 'title'
        : ev.location.toLowerCase().includes(q)
          ? 'location'
          : ev.description.toLowerCase().includes(q)
            ? 'description'
            : '';
      if (matchedField) {
        const cal = calendars.get(ev.calendarId);
        results.push({
          id: ev.id,
          kind: 'event',
          title: ev.title,
          subtitle: ev.location || ev.description.slice(0, 80) || cal?.name || 'Event',
          dateLabel: ymdFromDateInTz(ev.startAt, ev.timezone),
          color: ev.color ?? cal?.color ?? '#2563EB',
          matchedField,
        });
      }
    }

    for (const t of this.listTasks()) {
      const matchedField = t.title.toLowerCase().includes(q)
        ? 'title'
        : t.category.toLowerCase().includes(q)
          ? 'category'
          : t.description.toLowerCase().includes(q)
            ? 'description'
            : '';
      if (matchedField) {
        results.push({
          id: t.id,
          kind: 'task',
          title: t.title,
          subtitle: `${t.category} · ${t.priority} priority`,
          dateLabel: t.dueDate ?? 'No due date',
          status: t.status,
          matchedField,
        });
      }
    }

    for (const n of this.listNotes()) {
      const matchedField = n.title.toLowerCase().includes(q)
        ? 'title'
        : n.body.toLowerCase().includes(q)
          ? 'body'
          : '';
      if (matchedField) {
        results.push({
          id: n.id,
          kind: 'note',
          title: n.title,
          subtitle: n.body.replace(/\s+/g, ' ').slice(0, 90) || 'Empty note',
          dateLabel: n.updatedAt.slice(0, 10),
          matchedField,
        });
      }
    }

    return results.slice(0, 60);
  }

  public exportBackupBundle(): BackupPayload {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      appName: 'Eka Calendar',
      calendars: this.listCalendars(),
      events: this.listEvents(),
      tasks: this.listTasks(),
      notes: this.listNotes(),
      preferences: this.getPreferences(),
    };
  }

  public restoreBackupBundle(bundle: BackupPayload, mode: 'merge' | 'replace'): { restoredCount: number } {
    if (!bundle || bundle.schemaVersion !== 1 || bundle.appName !== 'Eka Calendar') {
      throw new Error('Invalid Eka backup bundle format.');
    }

    let restoredCount = 0;
    this.transaction(() => {
      if (mode === 'replace') {
        this.db.prepare('DELETE FROM notes').run();
        this.db.prepare('DELETE FROM tasks').run();
        this.db.prepare('DELETE FROM events').run();
        this.db.prepare('DELETE FROM reminders').run();
        this.db.prepare('DELETE FROM calendars').run();
      }

      const calIns = this.db.prepare(`
        INSERT OR REPLACE INTO calendars (id, name, color, description, is_default, is_visible, source, external_id, read_only, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of bundle.calendars) {
        calIns.run(
          c.id,
          c.name,
          c.color,
          c.description ?? '',
          c.isDefault ? 1 : 0,
          c.isVisible ? 1 : 0,
          c.source,
          c.externalId,
          c.readOnly ? 1 : 0,
          c.createdAt,
          c.updatedAt,
        );
        restoredCount++;
      }

      for (const ev of bundle.events) {
        this.db.prepare('DELETE FROM events WHERE id = ?').run(ev.id);
        this.db
          .prepare(
            `INSERT INTO events (
              id, calendar_id, title, description, location, url, start_at, end_at,
              timezone, all_day, color, status, external_uid, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            ev.id,
            ev.calendarId,
            ev.title,
            ev.description,
            ev.location,
            ev.url,
            ev.startAt,
            ev.endAt,
            ev.timezone,
            ev.allDay ? 1 : 0,
            ev.color,
            ev.status ?? 'confirmed',
            ev.externalUid,
            ev.createdAt,
            ev.updatedAt,
          );
        if (ev.recurrenceRule) {
          const r = ev.recurrenceRule;
          this.db
            .prepare(
              `INSERT INTO recurrence_rules (id, event_id, frequency, interval, weekdays_json, month_day, end_type, until_date, count)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              r.id,
              ev.id,
              r.frequency,
              r.interval,
              JSON.stringify(r.weekdays),
              r.monthDay,
              r.endType,
              r.untilDate,
              r.count,
            );
        }
        for (const ex of ev.exceptions) {
          this.db
            .prepare(
              `INSERT INTO event_exceptions (
                id, event_id, occurrence_key, exception_type,
                override_title, override_description, override_location, override_url,
                override_start_at, override_end_at, override_all_day, override_color, override_calendar_id, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              ex.id,
              ev.id,
              ex.occurrenceKey,
              ex.exceptionType,
              ex.overrideTitle,
              ex.overrideDescription,
              ex.overrideLocation,
              ex.overrideUrl,
              ex.overrideStartAt,
              ex.overrideEndAt,
              ex.overrideAllDay === null ? null : ex.overrideAllDay ? 1 : 0,
              ex.overrideColor,
              ex.overrideCalendarId,
              ex.createdAt,
            );
        }
        this.replaceReminders('event', ev.id, ev.reminders);
        restoredCount++;
      }

      for (const t of bundle.tasks) {
        this.db
          .prepare(
            `INSERT OR REPLACE INTO tasks (
              id, title, description, due_date, due_time, priority, status, category,
              linked_event_id, completed_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            t.id,
            t.title,
            t.description,
            t.dueDate,
            t.dueTime,
            t.priority,
            t.status,
            t.category,
            t.linkedEventId,
            t.completedAt,
            t.createdAt,
            t.updatedAt,
          );
        this.replaceReminders('task', t.id, t.reminders);
        restoredCount++;
      }

      for (const n of bundle.notes) {
        this.db
          .prepare(
            `INSERT OR REPLACE INTO notes (
              id, title, body, pinned, linked_event_id, linked_task_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            n.id,
            n.title,
            n.body,
            n.pinned ? 1 : 0,
            n.linkedEventId,
            n.linkedTaskId,
            n.createdAt,
            n.updatedAt,
          );
        restoredCount++;
      }

      if (bundle.preferences) {
        this.updatePreferences(bundle.preferences);
      }
    });

    return { restoredCount };
  }
}
