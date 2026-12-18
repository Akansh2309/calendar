import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderPlus,
  LayoutDashboard,
  Plus,
  Settings,
  Upload,
} from 'lucide-react';
import { useEkaStore, type MainSection } from '@/store/useEkaStore';
import { SquashToggle } from '@/components/motion/TactilePrimitives';
import {
  addDaysToYmd,
  formatMonthYear,
  formatWeekdayShort,
  getMonthGridYmds,
  parseYmd,
  ymdFromDateInTz,
} from '@shared/dates';
import { expandEventsInRange } from '@shared/recurrence';

export const Sidebar: React.FC = () => {
  const {
    activeSection,
    setActiveSection,
    calendars,
    events,
    tasks,
    notes,
    preferences,
    selectedDate,
    setSelectedDate,
    openEventModal,
    updateCalendar,
    setCalendarManagerOpen,
    setIcsModalOpen,
  } = useEkaStore();

  const todayYmd = ymdFromDateInTz(new Date(), preferences.timezone);
  const selectedParts = parseYmd(selectedDate);
  const [miniMonth, setMiniMonth] = useState<{ year: number; month: number }>({
    year: selectedParts.year,
    month: selectedParts.month,
  });

  const openTaskCount = useMemo(
    () => tasks.filter((t) => t.status !== 'completed').length,
    [tasks],
  );

  const miniCells = useMemo(
    () => getMonthGridYmds(miniMonth.year, miniMonth.month, preferences.firstDayOfWeek),
    [miniMonth.year, miniMonth.month, preferences.firstDayOfWeek],
  );

  const eventDaysInMiniMonth = useMemo(() => {
    if (miniCells.length === 0) return new Set<string>();
    const startIso = `${miniCells[0]}T00:00:00.000Z`;
    const endIso = `${addDaysToYmd(miniCells[miniCells.length - 1], 1)}T23:59:59.999Z`;
    const occs = expandEventsInRange(events, calendars, startIso, endIso);
    const set = new Set<string>();
    for (const o of occs) {
      set.add(ymdFromDateInTz(o.startAt, preferences.timezone));
    }
    return set;
  }, [miniCells, events, calendars, preferences.timezone]);

  const shiftMiniMonth = (delta: number) => {
    const total = miniMonth.year * 12 + (miniMonth.month - 1) + delta;
    setMiniMonth({ year: Math.floor(total / 12), month: (total % 12) + 1 });
  };

  const weekdayHeaders = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) =>
      formatWeekdayShort((preferences.firstDayOfWeek + i) % 7).slice(0, 2),
    );
  }, [preferences.firstDayOfWeek]);

  const navItems: Array<{
    id: MainSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'calendar', label: 'Calendar', icon: <CalendarIcon className="h-4 w-4" /> },
    {
      id: 'tasks',
      label: 'Tasks',
      icon: <CheckSquare className="h-4 w-4" />,
      badge: openTaskCount > 0 ? openTaskCount : undefined,
    },
    {
      id: 'notes',
      label: 'Notes',
      icon: <FileText className="h-4 w-4" />,
      badge: notes.length > 0 ? notes.length : undefined,
    },
  ];

  return (
    <aside
      className="flex h-full w-[252px] shrink-0 flex-col border-r"
      style={{
        backgroundColor: 'var(--bg-chrome)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* macOS Traffic Lights safe area + Brand */}
      <div className="app-drag-region flex items-center justify-between px-4 pt-9 pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold tracking-tight text-white shadow-xs"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            E
          </div>
          <div>
            <div className="text-[13.5px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
              Eka Calendar
            </div>
            <div className="text-[10.5px] text-[var(--text-muted)]">Local Workspace</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openEventModal({ initialDate: selectedDate })}
          title="New Event (Cmd+N)"
          className="app-no-drag flex h-7 w-7 items-center justify-center rounded-lg border text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="px-2.5 space-y-0.5">
        {navItems.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-elevated)',
                      boxShadow: 'var(--shadow-sm)',
                    }
                  : undefined
              }
            >
              <span className="flex items-center gap-2.5">
                <span style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className="tabular-nums rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mini Calendar Navigator */}
      <div className="mt-4 border-t px-3.5 pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[var(--text-primary)]">
            {formatMonthYear(miniMonth.year, miniMonth.month)}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMiniMonth(-1)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMiniMonth(1)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-[var(--text-muted)] mb-1">
          {weekdayHeaders.map((w, idx) => (
            <div key={idx} className="py-0.5">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {miniCells.map((ymd) => {
            const p = parseYmd(ymd);
            const inCurrentMonth = p.month === miniMonth.month && p.year === miniMonth.year;
            const isToday = ymd === todayYmd;
            const isSelected = ymd === selectedDate;
            const hasEvents = eventDaysInMiniMonth.has(ymd);
            return (
              <button
                key={ymd}
                type="button"
                onClick={() => {
                  setSelectedDate(ymd);
                  if (activeSection !== 'calendar') {
                    setActiveSection('calendar');
                  }
                }}
                className="relative flex h-7 w-full flex-col items-center justify-center rounded-md text-[11px] tabular-nums transition-colors cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--accent)'
                    : isToday
                      ? 'var(--accent-soft)'
                      : 'transparent',
                  color: isSelected
                    ? '#ffffff'
                    : isToday
                      ? 'var(--accent)'
                      : inCurrentMonth
                        ? 'var(--text-primary)'
                        : 'var(--text-muted)',
                  fontWeight: isToday || isSelected ? 600 : 400,
                }}
              >
                <span>{p.day}</span>
                {hasEvents && (
                  <span
                    className="absolute bottom-0.5 h-1 w-1 rounded-full"
                    style={{
                      backgroundColor: isSelected ? '#ffffff' : 'var(--accent)',
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Calendars List */}
      <div className="mt-4 flex-1 overflow-y-auto border-t px-3.5 pt-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Calendars
          </span>
          <button
            type="button"
            onClick={() => setCalendarManagerOpen(true)}
            title="Manage Calendars"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-1.5">
          {calendars.map((cal) => (
            <div
              key={cal.id}
              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] hover:bg-[var(--bg-hover)]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: cal.color }}
                />
                <span className="truncate font-medium text-[var(--text-primary)]">{cal.name}</span>
                {cal.source === 'macos' && (
                  <span className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 text-[9.5px] font-medium text-[var(--text-muted)]">
                    Mac
                  </span>
                )}
              </div>
              <SquashToggle
                checked={cal.isVisible}
                ariaLabel={`Toggle ${cal.name} visibility`}
                onChange={(next) => void updateCalendar(cal.id, { isVisible: next })}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="border-t p-2.5 space-y-1"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          type="button"
          onClick={() => setIcsModalOpen(true)}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span>Import / Export ICS</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
            activeSection === 'settings'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
          style={
            activeSection === 'settings'
              ? { backgroundColor: 'var(--bg-elevated)', boxShadow: 'var(--shadow-sm)' }
              : undefined
          }
        >
          <Settings
            className="h-3.5 w-3.5"
            style={{ color: activeSection === 'settings' ? 'var(--accent)' : 'var(--text-muted)' }}
          />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
};
