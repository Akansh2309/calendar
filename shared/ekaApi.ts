import type {
  AppBootstrapData,
  Calendar,
  CalendarEvent,
  IcsPreviewItem,
  IntegrationState,
  MacOSCalendarSummary,
  Note,
  NotificationRecord,
  PermissionStatus,
  RecurrenceEditScope,
  SearchResultItem,
  Task,
  UserPreferences,
} from './types';
import type {
  CalendarCreateInput,
  EventInput,
  NoteInput,
  PreferencesUpdateInput,
  TaskInput,
} from './schemas';

export type AppCommandEvent =
  | { type: 'new-event' }
  | { type: 'new-task' }
  | { type: 'new-note' }
  | { type: 'open-search' }
  | { type: 'open-settings' }
  | { type: 'navigate'; view: 'dashboard' | 'calendar' | 'tasks' | 'notes' | 'settings' }
  | { type: 'calendar-view'; mode: 'day' | 'week' | 'month' | 'agenda' }
  | { type: 'go-today' };

export interface EkaBridgeApi {
  bootstrap: () => Promise<AppBootstrapData>;
  // Calendars
  createCalendar: (input: Partial<CalendarCreateInput> & { name: string; color: string }) => Promise<Calendar>;
  updateCalendar: (id: string, patch: Partial<CalendarCreateInput>) => Promise<Calendar>;
  deleteCalendar: (id: string) => Promise<void>;
  // Events
  createEvent: (input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string }) => Promise<CalendarEvent>;
  updateEvent: (
    id: string,
    input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string },
    scope: RecurrenceEditScope,
    occurrenceKey?: string,
  ) => Promise<CalendarEvent[]>;
  deleteEvent: (
    id: string,
    scope: RecurrenceEditScope,
    occurrenceKey?: string,
  ) => Promise<CalendarEvent[]>;
  duplicateEvent: (id: string) => Promise<CalendarEvent>;
  // Tasks
  createTask: (input: Partial<TaskInput> & { title: string }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<TaskInput>) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;
  // Notes
  createNote: (input: Partial<NoteInput>) => Promise<Note>;
  updateNote: (id: string, patch: Partial<NoteInput>) => Promise<Note>;
  deleteNote: (id: string) => Promise<void>;
  // Search & Preferences
  search: (query: string) => Promise<SearchResultItem[]>;
  updatePreferences: (patch: PreferencesUpdateInput) => Promise<UserPreferences>;
  // Notifications
  getNotifications: () => Promise<NotificationRecord[]>;
  testNotification: () => Promise<{ ok: boolean; status: PermissionStatus }>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  clearNotificationHistory: () => Promise<void>;
  // ICS & Backup
  pickAndPreviewIcs: () => Promise<{ fileName: string; rawContent: string; preview: IcsPreviewItem[] } | null>;
  commitIcsImport: (params: {
    rawContent: string;
    targetCalendarId: string;
    duplicatePolicy: 'skip' | 'overwrite' | 'duplicate';
  }) => Promise<{ imported: number; updated: number; skipped: number; events: CalendarEvent[] }>;
  exportIcsFile: (calendarIds?: string[]) => Promise<{ filePath: string; count: number } | null>;
  exportBackupFile: () => Promise<{ filePath: string } | null>;
  pickAndRestoreBackup: (mode: 'merge' | 'replace') => Promise<{ restoredCount: number; payload: AppBootstrapData } | null>;
  revealDataFile: () => Promise<void>;
  // macOS EventKit
  getMacOsCalendarStatus: () => Promise<IntegrationState>;
  requestMacOsCalendarAccess: () => Promise<IntegrationState>;
  listMacOsCalendars: () => Promise<MacOSCalendarSummary[]>;
  importFromMacOsCalendars: (params: {
    calendarIds: string[];
    startIso: string;
    endIso: string;
  }) => Promise<{
    imported: number;
    skipped: number;
    calendars: Calendar[];
    events: CalendarEvent[];
    integration: IntegrationState;
  }>;
  exportEventToMacOsCalendar: (params: {
    eventId: string;
    targetMacCalendarId: string;
  }) => Promise<{ uid: string; externalId: string }>;
  // Events from Main -> Renderer
  onNotificationCreated: (cb: (rec: NotificationRecord) => void) => () => void;
  onSystemAppearanceChanged: (cb: (shouldUseDark: boolean) => void) => () => void;
  onAppCommand: (cb: (cmd: AppCommandEvent) => void) => () => void;
}
