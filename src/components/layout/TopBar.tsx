import React, { useMemo } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useEkaStore, type CalendarViewMode } from '@/store/useEkaStore';
import { GlideTabs } from '@/components/motion/TactilePrimitives';
import {
  addDaysToYmd,
  formatMonthYear,
  formatYmdByPreference,
  parseYmd,
  ymdFromDateInTz,
} from '@shared/dates';

export const TopBar: React.FC = () => {
  const {
    activeSection,
    calendarView,
    setCalendarView,
    selectedDate,
    setSelectedDate,
    preferences,
    notifications,
    notificationsOpen,
    setNotificationsOpen,
    markAllNotificationsRead,
    dismissNotification,
    setSearchOpen,
    openEventModal,
  } = useEkaStore();

  const unreadCount = useMemo(
    () =>
      notifications.filter(
        (n) => !n.readAt && (n.status === 'delivered' || n.status === 'missed'),
      ).length,
    [notifications],
  );

  const shiftPeriod = (direction: -1 | 1) => {
    if (calendarView === 'day') {
      setSelectedDate(addDaysToYmd(selectedDate, direction));
      return;
    }
    if (calendarView === 'week') {
      setSelectedDate(addDaysToYmd(selectedDate, direction * 7));
      return;
    }
    if (calendarView === 'month') {
      const p = parseYmd(selectedDate);
      const total = p.year * 12 + (p.month - 1) + direction;
      const ny = Math.floor(total / 12);
      const nm = (total % 12) + 1;
      const clampedDay = Math.min(p.day, new Date(Date.UTC(ny, nm, 0)).getUTCDate());
      setSelectedDate(
        `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`,
      );
      return;
    }
    setSelectedDate(addDaysToYmd(selectedDate, direction * 14));
  };

  const jumpToToday = () => {
    setSelectedDate(ymdFromDateInTz(new Date(), preferences.timezone));
  };

  const headerTitle = useMemo(() => {
    if (activeSection === 'dashboard') return 'Dashboard';
    if (activeSection === 'tasks') return 'Tasks';
    if (activeSection === 'notes') return 'Notes';
    if (activeSection === 'settings') return 'Settings';
    const p = parseYmd(selectedDate);
    if (calendarView === 'day') return formatYmdByPreference(selectedDate, preferences.dateFormat);
    return formatMonthYear(p.year, p.month);
  }, [activeSection, calendarView, selectedDate, preferences.dateFormat]);

  const viewOptions: Array<{ value: CalendarViewMode; label: string }> = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'agenda', label: 'Agenda' },
  ];

  return (
    <header
      className="app-drag-region relative z-20 flex h-14 shrink-0 items-center justify-between border-b px-5"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left: Title + Calendar Period Navigation */}
      <div className="app-no-drag flex items-center gap-3">
        <h1 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
          {headerTitle}
        </h1>
        {activeSection === 'calendar' && (
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              aria-label="Previous period"
              className="rounded-lg border p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-lg border px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              aria-label="Next period"
              className="rounded-lg border p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Tactile GlideTabs for Calendar Views */}
      <div className="app-no-drag">
        {activeSection === 'calendar' && (
          <GlideTabs
            options={viewOptions}
            value={calendarView}
            onChange={setCalendarView}
            size="sm"
          />
        )}
      </div>

      {/* Right: Search, Notifications, New Event */}
      <div className="app-no-drag flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="rounded border px-1 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            ⌘K
          </kbd>
        </button>

        {/* Notifications Popover Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label="Reminders & Alerts"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg border text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white tabular-nums"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notificationsOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border z-40"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-3.5 py-2.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    Reminder Alerts
                  </span>
                  <div className="flex items-center gap-1">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {notifications.filter((n) => n.status !== 'dismissed').length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                      No delivered or missed reminders yet.
                    </div>
                  ) : (
                    notifications
                      .filter((n) => n.status !== 'dismissed')
                      .slice(0, 20)
                      .map((n) => (
                        <div key={n.id} className="flex items-start justify-between gap-2 px-3.5 py-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                                {n.title}
                              </span>
                              {n.status === 'missed' && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                  Missed
                                </span>
                              )}
                            </div>
                            <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">{n.body}</p>
                          </div>
                          <button
                            type="button"
                            title="Dismiss"
                            onClick={() => void dismissNotification(n.id)}
                            className="shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => openEventModal({ initialDate: selectedDate })}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Event</span>
        </button>
      </div>
    </header>
  );
};
