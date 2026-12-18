import { create } from 'zustand';
import type {
  AppBootstrapData,
  Calendar,
  CalendarEvent,
  EventOccurrence,
  IntegrationState,
  Note,
  NotificationRecord,
  RecurrenceEditScope,
  Task,
  UserPreferences,
} from '@shared/types';
import type {
  CalendarCreateInput,
  EventInput,
  NoteInput,
  PreferencesUpdateInput,
  TaskInput,
} from '@shared/schemas';
import { getLocalTimeZone, ymdFromDateInTz } from '@shared/dates';
import { getEkaBridge } from '../lib/bridge';

export type MainSection = 'dashboard' | 'calendar' | 'tasks' | 'notes' | 'settings';
export type CalendarViewMode = 'day' | 'week' | 'month' | 'agenda';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface EventDraft {
  id?: string;
  occurrenceKey?: string;
  isRecurring?: boolean;
  initialDate?: string;
  calendarId?: string;
  title?: string;
  description?: string;
  location?: string;
  url?: string;
  startAt?: string;
  endAt?: string;
  allDay?: boolean;
  color?: string | null;
}

interface EkaState {
  loading: boolean;
  error: string | null;
  dbPath: string;
  platform: string;
  appVersion: string;
  systemDark: boolean;

  activeSection: MainSection;
  calendarView: CalendarViewMode;
  selectedDate: string;

  calendars: Calendar[];
  events: CalendarEvent[];
  tasks: Task[];
  notes: Note[];
  preferences: UserPreferences;
  notifications: NotificationRecord[];
  integrations: Record<'macos_eventkit' | 'macos_notifications', IntegrationState>;

  // Interactive UI state
  selectedOccurrence: EventOccurrence | null;
  eventModalOpen: boolean;
  eventDraft: EventDraft | null;
  taskModalOpen: boolean;
  editingTask: Task | null;
  calendarManagerOpen: boolean;
  searchOpen: boolean;
  notificationsOpen: boolean;
  icsModalOpen: boolean;
  selectedNoteId: string | null;
  toasts: ToastMessage[];

  // Actions
  bootstrap: () => Promise<void>;
  setSystemDark: (dark: boolean) => void;
  setActiveSection: (section: MainSection) => void;
  setCalendarView: (view: CalendarViewMode) => void;
  setSelectedDate: (ymd: string) => void;
  jumpToToday: () => void;

  openEventModal: (draft?: EventDraft | null) => void;
  closeEventModal: () => void;
  openTaskModal: (task?: Task | null) => void;
  closeTaskModal: () => void;
  setCalendarManagerOpen: (open: boolean) => void;
  setSelectedOccurrence: (occ: EventOccurrence | null) => void;
  setSearchOpen: (open: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  setIcsModalOpen: (open: boolean) => void;
  setSelectedNoteId: (id: string | null) => void;

  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Persisted mutations
  createCalendar: (input: Partial<CalendarCreateInput> & { name: string; color: string }) => Promise<Calendar>;
  updateCalendar: (id: string, patch: Partial<CalendarCreateInput>) => Promise<void>;
  deleteCalendar: (id: string) => Promise<void>;

  createEvent: (input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string }) => Promise<CalendarEvent>;
  updateEvent: (
    id: string,
    input: Partial<EventInput> & { calendarId: string; title: string; startAt: string; endAt: string },
    scope: RecurrenceEditScope,
    occurrenceKey?: string,
  ) => Promise<void>;
  deleteEvent: (id: string, scope: RecurrenceEditScope, occurrenceKey?: string) => Promise<void>;
  duplicateEvent: (id: string) => Promise<void>;

  createTask: (input: Partial<TaskInput> & { title: string }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<TaskInput>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  createNote: (input?: Partial<NoteInput>) => Promise<Note>;
  updateNote: (id: string, patch: Partial<NoteInput>) => Promise<Note>;
  deleteNote: (id: string) => Promise<void>;

  updatePreferences: (patch: PreferencesUpdateInput) => Promise<void>;
  appendNotification: (rec: NotificationRecord) => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  clearNotificationHistory: () => Promise<void>;
  replaceFromBootstrap: (data: AppBootstrapData) => void;
  setEventsAndCalendars: (calendars: Calendar[], events: CalendarEvent[], integration?: IntegrationState) => void;
}

const initialTz = getLocalTimeZone();

const defaultPreferences: UserPreferences = {
  appearance: 'system',
  dateFormat: 'MMM d, yyyy',
  timeFormat: '12h',
  firstDayOfWeek: 1,
  timezone: initialTz,
  defaultCalendarId: 'cal-personal',
  defaultEventDurationMinutes: 60,
  defaultReminderMinutes: 15,
  notificationsEnabled: true,
  openAtLogin: false,
  macosCalendarSyncEnabled: false,
  showWeekNumbers: false,
};

export const useEkaStore = create<EkaState>((set, get) => ({
  loading: true,
  error: null,
  dbPath: '',
  platform: 'darwin',
  appVersion: '0.1.0',
  systemDark:
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches,

  activeSection: 'dashboard',
  calendarView: 'week',
  selectedDate: ymdFromDateInTz(new Date(), initialTz),

  calendars: [],
  events: [],
  tasks: [],
  notes: [],
  preferences: defaultPreferences,
  notifications: [],
  integrations: {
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
  },

  selectedOccurrence: null,
  eventModalOpen: false,
  eventDraft: null,
  taskModalOpen: false,
  editingTask: null,
  calendarManagerOpen: false,
  searchOpen: false,
  notificationsOpen: false,
  icsModalOpen: false,
  selectedNoteId: null,
  toasts: [],

  bootstrap: async () => {
    try {
      set({ loading: true, error: null });
      const data = await getEkaBridge().bootstrap();
      const tz = data.preferences.timezone || initialTz;
      set({
        loading: false,
        calendars: data.calendars,
        events: data.events,
        tasks: data.tasks,
        notes: data.notes,
        preferences: data.preferences,
        notifications: data.notifications,
        integrations: data.integrations,
        dbPath: data.dbPath,
        platform: data.platform,
        appVersion: data.appVersion,
        selectedDate: ymdFromDateInTz(new Date(), tz),
        selectedNoteId: data.notes[0]?.id ?? null,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to initialize Eka Calendar',
      });
    }
  },

  setSystemDark: (systemDark) => set({ systemDark }),
  setActiveSection: (activeSection) => set({ activeSection }),
  setCalendarView: (calendarView) => set({ calendarView }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  jumpToToday: () => {
    const tz = get().preferences.timezone || initialTz;
    set({ selectedDate: ymdFromDateInTz(new Date(), tz) });
  },

  openEventModal: (draft = null) => set({ eventModalOpen: true, eventDraft: draft }),
  closeEventModal: () => set({ eventModalOpen: false, eventDraft: null }),
  openTaskModal: (task = null) => set({ taskModalOpen: true, editingTask: task }),
  closeTaskModal: () => set({ taskModalOpen: false, editingTask: null }),
  setCalendarManagerOpen: (calendarManagerOpen) => set({ calendarManagerOpen }),
  setSelectedOccurrence: (selectedOccurrence) => set({ selectedOccurrence }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
  setIcsModalOpen: (icsModalOpen) => set({ icsModalOpen }),
  setSelectedNoteId: (selectedNoteId) => set({ selectedNoteId }),

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  createCalendar: async (input) => {
    const cal = await getEkaBridge().createCalendar(input);
    set((s) => ({
      calendars: cal.isDefault
        ? [...s.calendars.map((c) => ({ ...c, isDefault: false })), cal]
        : [...s.calendars, cal],
    }));
    get().pushToast({ tone: 'success', title: `Calendar "${cal.name}" created` });
    return cal;
  },

  updateCalendar: async (id, patch) => {
    const updated = await getEkaBridge().updateCalendar(id, patch);
    set((s) => ({
      calendars: s.calendars.map((c) => {
        if (c.id === id) return updated;
        return updated.isDefault ? { ...c, isDefault: false } : c;
      }),
    }));
  },

  deleteCalendar: async (id) => {
    await getEkaBridge().deleteCalendar(id);
    const fresh = await getEkaBridge().bootstrap();
    set({ calendars: fresh.calendars, events: fresh.events });
    get().pushToast({ tone: 'info', title: 'Calendar removed' });
  },

  createEvent: async (input) => {
    const created = await getEkaBridge().createEvent(input);
    set((s) => ({ events: [...s.events, created] }));
    get().pushToast({ tone: 'success', title: 'Event saved', detail: created.title });
    return created;
  },

  updateEvent: async (id, input, scope, occurrenceKey) => {
    const events = await getEkaBridge().updateEvent(id, input, scope, occurrenceKey);
    set({ events, selectedOccurrence: null });
    get().pushToast({ tone: 'success', title: 'Event updated' });
  },

  deleteEvent: async (id, scope, occurrenceKey) => {
    const events = await getEkaBridge().deleteEvent(id, scope, occurrenceKey);
    set({ events, selectedOccurrence: null });
    get().pushToast({ tone: 'info', title: 'Event deleted' });
  },

  duplicateEvent: async (id) => {
    const created = await getEkaBridge().duplicateEvent(id);
    set((s) => ({ events: [...s.events, created] }));
    get().pushToast({ tone: 'success', title: 'Event duplicated', detail: created.title });
  },

  createTask: async (input) => {
    const created = await getEkaBridge().createTask(input);
    set((s) => ({ tasks: [created, ...s.tasks] }));
    get().pushToast({ tone: 'success', title: 'Task added', detail: created.title });
    return created;
  },

  updateTask: async (id, patch) => {
    const updated = await getEkaBridge().updateTask(id, patch);
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? updated : t)) }));
  },

  deleteTask: async (id) => {
    await getEkaBridge().deleteTask(id);
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    get().pushToast({ tone: 'info', title: 'Task deleted' });
  },

  createNote: async (input = {}) => {
    const created = await getEkaBridge().createNote(input);
    set((s) => ({ notes: [created, ...s.notes], selectedNoteId: created.id }));
    return created;
  },

  updateNote: async (id, patch) => {
    const updated = await getEkaBridge().updateNote(id, patch);
    set((s) => ({
      notes: s.notes.map((n) => (n.id === id ? updated : n)),
    }));
    return updated;
  },

  deleteNote: async (id) => {
    await getEkaBridge().deleteNote(id);
    set((s) => {
      const remaining = s.notes.filter((n) => n.id !== id);
      return {
        notes: remaining,
        selectedNoteId: s.selectedNoteId === id ? remaining[0]?.id ?? null : s.selectedNoteId,
      };
    });
    get().pushToast({ tone: 'info', title: 'Note deleted' });
  },

  updatePreferences: async (patch) => {
    const next = await getEkaBridge().updatePreferences(patch);
    set({ preferences: next });
  },

  appendNotification: (rec) => {
    set((s) => {
      if (s.notifications.some((n) => n.id === rec.id)) return s;
      return { notifications: [rec, ...s.notifications] };
    });
  },

  markNotificationRead: async (id) => {
    await getEkaBridge().markNotificationRead(id);
    const now = new Date().toISOString();
    set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? now } : n)),
    }));
  },

  markAllNotificationsRead: async () => {
    await getEkaBridge().markAllNotificationsRead();
    const now = new Date().toISOString();
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, readAt: n.readAt ?? now })),
    }));
  },

  dismissNotification: async (id) => {
    await getEkaBridge().dismissNotification(id);
    set((s) => ({
      notifications: s.notifications.map((n) => (n.id === id ? { ...n, status: 'dismissed' } : n)),
    }));
  },

  clearNotificationHistory: async () => {
    await getEkaBridge().clearNotificationHistory();
    set({ notifications: [] });
  },

  replaceFromBootstrap: (data) => {
    set({
      calendars: data.calendars,
      events: data.events,
      tasks: data.tasks,
      notes: data.notes,
      preferences: data.preferences,
      notifications: data.notifications,
      integrations: data.integrations,
      selectedNoteId: data.notes[0]?.id ?? null,
    });
  },

  setEventsAndCalendars: (calendars, events, integration) => {
    set((s) => ({
      calendars,
      events,
      integrations: integration
        ? { ...s.integrations, macos_eventkit: integration }
        : s.integrations,
    }));
  },
}));
