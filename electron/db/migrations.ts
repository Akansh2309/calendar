export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_eka_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS calendars (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        is_visible INTEGER NOT NULL DEFAULT 1,
        source TEXT NOT NULL DEFAULT 'local',
        external_id TEXT,
        read_only INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        calendar_id TEXT NOT NULL REFERENCES calendars(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        timezone TEXT NOT NULL,
        all_day INTEGER NOT NULL DEFAULT 0,
        color TEXT,
        status TEXT NOT NULL DEFAULT 'confirmed',
        external_uid TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_events_calendar_id ON events(calendar_id);
      CREATE INDEX IF NOT EXISTS idx_events_range ON events(start_at, end_at);
      CREATE INDEX IF NOT EXISTS idx_events_external_uid ON events(external_uid);

      CREATE TABLE IF NOT EXISTS recurrence_rules (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
        frequency TEXT NOT NULL,
        interval INTEGER NOT NULL DEFAULT 1,
        weekdays_json TEXT NOT NULL DEFAULT '[]',
        month_day INTEGER,
        end_type TEXT NOT NULL DEFAULT 'never',
        until_date TEXT,
        count INTEGER
      );

      CREATE TABLE IF NOT EXISTS event_exceptions (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        occurrence_key TEXT NOT NULL,
        exception_type TEXT NOT NULL,
        override_title TEXT,
        override_description TEXT,
        override_location TEXT,
        override_url TEXT,
        override_start_at TEXT,
        override_end_at TEXT,
        override_all_day INTEGER,
        override_color TEXT,
        override_calendar_id TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(event_id, occurrence_key)
      );

      CREATE INDEX IF NOT EXISTS idx_exceptions_event_id ON event_exceptions(event_id);

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        offset_minutes INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_reminders_target ON reminders(target_type, target_id);

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        due_date TEXT,
        due_time TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'not_started',
        category TEXT NOT NULL DEFAULT 'Inbox',
        linked_event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT 'Untitled note',
        body TEXT NOT NULL DEFAULT '',
        pinned INTEGER NOT NULL DEFAULT 0,
        linked_event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
        linked_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);

      CREATE TABLE IF NOT EXISTS preferences (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notification_records (
        id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        occurrence_key TEXT NOT NULL,
        fire_at TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL,
        delivered_at TEXT,
        read_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(target_type, target_id, occurrence_key, fire_at)
      );

      CREATE INDEX IF NOT EXISTS idx_notif_fire_at ON notification_records(status, fire_at);

      CREATE TABLE IF NOT EXISTS integrations (
        provider TEXT PRIMARY KEY,
        permission_status TEXT NOT NULL DEFAULT 'not_determined',
        last_sync_at TEXT,
        last_error TEXT,
        selected_calendar_ids_json TEXT NOT NULL DEFAULT '[]'
      );
    `,
  },
];
