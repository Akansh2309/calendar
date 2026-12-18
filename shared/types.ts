export type CalendarSource = 'local' | 'macos';

export interface Calendar {
  id: string;
  name: string;
  color: string;
  description: string;
  isVisible: boolean;
  isDefault: boolean;
  source: CalendarSource;
  externalId: string | null;
  readOnly: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RecurrenceEndType = 'never' | 'until' | 'count';
export type RecurrenceEditScope = 'this' | 'this_and_following' | 'entire_series';

export interface RecurrenceRule {
  id: string;
  eventId: string;
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[]; // 0 = Sun .. 6 = Sat
  monthDay: number | null;
  endType: RecurrenceEndType;
  untilDate: string | null; // YYYY-MM-DD in event timezone
  count: number | null;
}

export interface EventException {
  id: string;
  eventId: string;
  occurrenceKey: string; // Original occurrence start ISO UTC (or YYYY-MM-DD for all-day)
  exceptionType: 'skip' | 'override';
  overrideTitle: string | null;
  overrideDescription: string | null;
  overrideLocation: string | null;
  overrideUrl: string | null;
  overrideStartAt: string | null;
  overrideEndAt: string | null;
  overrideAllDay: boolean | null;
  overrideColor: string | null;
  overrideCalendarId: string | null;
  createdAt: string;
}

export type ReminderTargetType = 'event' | 'task';

export interface Reminder {
  id: string;
  targetType: ReminderTargetType;
  targetId: string;
  offsetMinutes: number;
  enabled: boolean;
}

export type EventStatus = 'confirmed' | 'tentative' | 'cancelled';

export interface CalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  description: string;
  location: string;
  url: string;
  startAt: string; // ISO 8601 UTC
  endAt: string; // ISO 8601 UTC
  allDay: boolean;
  timezone: string;
  color: string | null;
  status: EventStatus;
  externalUid: string | null;
  createdAt: string;
  updatedAt: string;
  recurrenceRule: RecurrenceRule | null;
  exceptions: EventException[];
  reminders: Reminder[];
}

export interface EventOccurrence {
  occurrenceId: string;
  eventId: string;
  occurrenceKey: string;
  calendarId: string;
  title: string;
  description: string;
  location: string;
  url: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  timezone: string;
  color: string;
  status: EventStatus;
  isRecurring: boolean;
  isException: boolean;
  readOnly: boolean;
  recurrenceRule: RecurrenceRule | null;
  reminders: Reminder[];
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'not_started' | 'in_progress' | 'completed';

export interface Task {
  id: string;
  title: string;
  description: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  priority: TaskPriority;
  status: TaskStatus;
  category: string;
  linkedEventId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reminders: Reminder[];
}

export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  linkedEventId: string | null;
  linkedTaskId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AppearanceMode = 'system' | 'light' | 'dark';
export type DateFormatOption = 'MMM d, yyyy' | 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd';
export type TimeFormatOption = '12h' | '24h';

export type PermissionStatus = 'not_determined' | 'denied' | 'restricted' | 'authorized' | 'unavailable';

export interface UserPreferences {
  appearance: AppearanceMode;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  firstDayOfWeek: 0 | 1 | 6;
  timezone: string;
  defaultCalendarId: string;
  defaultEventDurationMinutes: number;
  defaultReminderMinutes: number | null;
  notificationsEnabled: boolean;
  openAtLogin: boolean;
  macosCalendarSyncEnabled: boolean;
  showWeekNumbers: boolean;
}

export type NotificationDeliveryStatus = 'pending' | 'delivered' | 'missed' | 'cancelled' | 'dismissed';

export interface NotificationRecord {
  id: string;
  targetType: ReminderTargetType;
  targetId: string;
  occurrenceKey: string;
  fireAt: string;
  title: string;
  body: string;
  status: NotificationDeliveryStatus;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface IntegrationState {
  provider: 'macos_eventkit' | 'macos_notifications';
  permissionStatus: PermissionStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  selectedCalendarIds: string[];
}

export interface AppBootstrapData {
  calendars: Calendar[];
  events: CalendarEvent[];
  tasks: Task[];
  notes: Note[];
  preferences: UserPreferences;
  notifications: NotificationRecord[];
  integrations: Record<'macos_eventkit' | 'macos_notifications', IntegrationState>;
  dbPath: string;
  platform: string;
  appVersion: string;
}

export interface SearchResultItem {
  id: string;
  kind: 'event' | 'task' | 'note';
  title: string;
  subtitle: string;
  dateLabel: string;
  color?: string;
  status?: TaskStatus;
  matchedField: string;
}

export interface IcsPreviewItem {
  uid: string;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string;
  description: string;
  hasRecurrence: boolean;
  rruleText: string | null;
  isDuplicate: boolean;
  existingEventId: string | null;
  validationError: string | null;
}

export interface IcsImportSummary {
  imported: number;
  skippedDuplicates: number;
  updatedDuplicates: number;
  errors: string[];
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  appName: 'Eka Calendar';
  calendars: Calendar[];
  events: CalendarEvent[];
  tasks: Task[];
  notes: Note[];
  preferences: UserPreferences;
}

export interface MacOSCalendarSummary {
  externalId: string;
  title: string;
  color: string;
  allowsContentModifications: boolean;
  sourceTitle: string;
}

export interface MacOSEventSummary {
  externalUid: string;
  externalCalendarId: string;
  calendarTitle: string;
  title: string;
  notes: string;
  location: string;
  url: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  hasRecurrence: boolean;
}
