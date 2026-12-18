import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  MapPin,
  Plus,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressMorphButton } from '@/components/motion/TactilePrimitives';
import {
  addDaysToYmd,
  formatTimeFromParts,
  formatWeekdayLong,
  formatYmdByPreference,
  getZonedParts,
  weekdayFromYmd,
  ymdFromDateInTz,
  zonedPartsToUtcDate,
  parseYmd,
} from '@shared/dates';
import { expandEventsInRange } from '@shared/recurrence';

export const DashboardView: React.FC = () => {
  const {
    calendars,
    events,
    tasks,
    notes,
    preferences,
    setActiveSection,
    setCalendarView,
    setSelectedDate,
    setSelectedOccurrence,
    openEventModal,
    createTask,
    updateTask,
    createNote,
    setSelectedNoteId,
  } = useEkaStore();

  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const tz = preferences.timezone;
  const now = new Date();
  const todayYmd = ymdFromDateInTz(now, tz);
  const nowParts = getZonedParts(now, tz);

  const greeting = useMemo(() => {
    if (nowParts.hour < 12) return 'Good morning';
    if (nowParts.hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [nowParts.hour]);

  const todayRange = useMemo(() => {
    const p = parseYmd(todayYmd);
    const start = zonedPartsToUtcDate(
      { year: p.year, month: p.month, day: p.day, hour: 0, minute: 0, second: 0 },
      tz,
    );
    const end = zonedPartsToUtcDate(
      { year: p.year, month: p.month, day: p.day, hour: 23, minute: 59, second: 59 },
      tz,
    );
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }, [todayYmd, tz]);

  const upcomingRange = useMemo(() => {
    const tomorrowYmd = addDaysToYmd(todayYmd, 1);
    const endYmd = addDaysToYmd(todayYmd, 7);
    const pStart = parseYmd(tomorrowYmd);
    const pEnd = parseYmd(endYmd);
    return {
      startIso: zonedPartsToUtcDate(
        { year: pStart.year, month: pStart.month, day: pStart.day, hour: 0, minute: 0, second: 0 },
        tz,
      ).toISOString(),
      endIso: zonedPartsToUtcDate(
        { year: pEnd.year, month: pEnd.month, day: pEnd.day, hour: 23, minute: 59, second: 59 },
        tz,
      ).toISOString(),
    };
  }, [todayYmd, tz]);

  const todayOccurrences = useMemo(
    () => expandEventsInRange(events, calendars, todayRange.startIso, todayRange.endIso),
    [events, calendars, todayRange],
  );

  const upcomingOccurrences = useMemo(
    () => expandEventsInRange(events, calendars, upcomingRange.startIso, upcomingRange.endIso).slice(0, 8),
    [events, calendars, upcomingRange],
  );

  const overdueTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status !== 'completed' && t.dueDate !== null && t.dueDate < todayYmd,
      ),
    [tasks, todayYmd],
  );

  const dueTodayTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed' && t.dueDate === todayYmd),
    [tasks, todayYmd],
  );

  const nextUpcomingToday = useMemo(
    () =>
      todayOccurrences.find(
        (o) => !o.allDay && Date.parse(o.endAt) >= now.getTime(),
      ) ?? null,
    [todayOccurrences, now],
  );

  const handleQuickAddTask = async () => {
    if (!quickTaskTitle.trim()) return;
    await createTask({
      title: quickTaskTitle.trim(),
      dueDate: todayYmd,
      priority: 'medium',
      status: 'not_started',
      category: 'Inbox',
    });
    setQuickTaskTitle('');
  };

  const handleQuickCreateNote = async () => {
    const created = await createNote({
      title: `Daily Note · ${formatYmdByPreference(todayYmd, preferences.dateFormat)}`,
      body: '',
    });
    setSelectedNoteId(created.id);
    setActiveSection('notes');
  };

  const todayWeekday = formatWeekdayLong(weekdayFromYmd(todayYmd));
  const todayFormatted = formatYmdByPreference(todayYmd, preferences.dateFormat);

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Greeting & Quick Actions */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
              <span>{todayWeekday}</span>
              <span>·</span>
              <span className="tabular-nums">{todayFormatted}</span>
              <span>·</span>
              <span>{tz}</span>
            </div>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {greeting}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {todayOccurrences.length === 0 && dueTodayTasks.length === 0 && overdueTasks.length === 0
                ? 'Your schedule is clear today. Plan a focus block or capture a task.'
                : `${todayOccurrences.length} event${todayOccurrences.length === 1 ? '' : 's'} today · ${
                    dueTodayTasks.length + overdueTasks.length
                  } task${dueTodayTasks.length + overdueTasks.length === 1 ? '' : 's'} needing attention`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEventModal({ initialDate: todayYmd })}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Quick Event</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('tasks')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Tasks</span>
            </button>
            <button
              type="button"
              onClick={() => void handleQuickCreateNote()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <FileText className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Quick Note</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Today&apos;s Events
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {todayOccurrences.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayYmd);
                  setCalendarView('day');
                  setActiveSection('calendar');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Day view <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Next Up
            </div>
            <div className="mt-1.5 truncate text-sm font-medium text-[var(--text-primary)]">
              {nextUpcomingToday ? nextUpcomingToday.title : 'No remaining timed events'}
            </div>
            {nextUpcomingToday && (
              <div className="mt-0.5 text-xs tabular-nums text-[var(--text-secondary)]">
                {(() => {
                  const s = getZonedParts(nextUpcomingToday.startAt, tz);
                  return formatTimeFromParts(s.hour, s.minute, preferences.timeFormat);
                })()}
              </div>
            )}
          </div>

          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Due Today / Overdue
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {dueTodayTasks.length + overdueTasks.length}
              </span>
              {overdueTasks.length > 0 && (
                <span className="rounded-md bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--danger)]">
                  {overdueTasks.length} overdue
                </span>
              )}
            </div>
          </div>

          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Notes
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {notes.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveSection('notes')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Open notes <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Columns */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Today's Agenda (7 cols) */}
          <section
            className="lg:col-span-7 rounded-2xl border p-5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-hairline)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Today&apos;s Agenda
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayYmd);
                  setActiveSection('calendar');
                }}
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Open Calendar →
              </button>
            </div>

            {todayOccurrences.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-4 w-4" />}
                title="Nothing scheduled today"
                description="Create an event or focus block to structure your day."
                action={
                  <button
                    type="button"
                    onClick={() => openEventModal({ initialDate: todayYmd })}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    Schedule Event
                  </button>
                }
              />
            ) : (
              <div className="space-y-2">
                {todayOccurrences.map((occ) => {
                  const s = getZonedParts(occ.startAt, tz);
                  const e = getZonedParts(occ.endAt, tz);
                  const timeText = occ.allDay
                    ? 'All day'
                    : `${formatTimeFromParts(s.hour, s.minute, preferences.timeFormat)} – ${formatTimeFromParts(
                        e.hour,
                        e.minute,
                        preferences.timeFormat,
                      )}`;
                  return (
                    <button
                      key={occ.occurrenceId}
                      type="button"
                      onClick={() => setSelectedOccurrence(occ)}
                      className="flex w-full items-center gap-3.5 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <span
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: occ.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                            {occ.title}
                          </span>
                          {occ.isRecurring && (
                            <Repeat className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3 text-[var(--text-muted)]" />
                            {timeText}
                          </span>
                          {occ.location && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="h-3 w-3 text-[var(--text-muted)]" />
                              {occ.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Upcoming 7 Days */}
            <div className="mt-6 border-t pt-5" style={{ borderColor: 'var(--border-hairline)' }}>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Upcoming (Next 7 Days)
              </h4>
              {upcomingOccurrences.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No upcoming events in the next 7 days.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {upcomingOccurrences.map((occ) => {
                    const ymd = ymdFromDateInTz(occ.startAt, tz);
                    const s = getZonedParts(occ.startAt, tz);
                    return (
                      <button
                        key={occ.occurrenceId}
                        type="button"
                        onClick={() => setSelectedOccurrence(occ)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: occ.color }}
                          />
                          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {occ.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11.5px] tabular-nums text-[var(--text-secondary)]">
                          {formatYmdByPreference(ymd, preferences.dateFormat)}
                          {occ.allDay
                            ? ' · All day'
                            : ` · ${formatTimeFromParts(s.hour, s.minute, preferences.timeFormat)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Tasks + Recent Notes (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            {/* Tasks Due Today & Overdue */}
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Tasks for Today
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('tasks')}
                  className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  All Tasks →
                </button>
              </div>

              {/* Quick Task Input */}
              <div className="mb-3 flex gap-2">
                <input
                  type="text"
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && quickTaskTitle.trim()) {
                      void handleQuickAddTask();
                    }
                  }}
                  placeholder="Quick task due today…"
                  className="flex-1 rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-chrome)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <ProgressMorphButton
                  label="Add"
                  loadingLabel="Saving…"
                  successLabel="Added"
                  disabled={!quickTaskTitle.trim()}
                  onClick={handleQuickAddTask}
                />
              </div>

              {overdueTasks.length === 0 && dueTodayTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed py-6 text-center text-xs text-[var(--text-muted)]">
                  No tasks due today or overdue.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {[...overdueTasks, ...dueTodayTasks].slice(0, 8).map((task) => {
                    const isOverdue = task.dueDate !== null && task.dueDate < todayYmd;
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-[var(--bg-hover)]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void updateTask(task.id, {
                              status: task.status === 'completed' ? 'not_started' : 'completed',
                            })
                          }
                          className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                        >
                          {task.status === 'completed' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                          )}
                          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {task.title}
                          </span>
                        </button>
                        {isOverdue ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--danger)]">
                            <AlertCircle className="h-3 w-3" />
                            Overdue
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                            {task.dueTime ?? 'Today'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Notes */}
            <section
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Recent Notes</h3>
                <button
                  type="button"
                  onClick={() => void handleQuickCreateNote()}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  + New Note
                </button>
              </div>
              {notes.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Capture meeting thoughts or linked notes anytime.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {notes.slice(0, 4).map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        setSelectedNoteId(note.id);
                        setActiveSection('notes');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {note.title}
                        </div>
                        <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                          {note.body.replace(/\s+/g, ' ').slice(0, 70) || 'Empty note'}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                        {note.updatedAt.slice(0, 10)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
