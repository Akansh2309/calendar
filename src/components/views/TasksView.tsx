import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { GlideTabs } from '@/components/motion/TactilePrimitives';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  addDaysToYmd,
  formatYmdByPreference,
  ymdFromDateInTz,
} from '@shared/dates';
import type { Task, TaskPriority } from '@shared/types';

type TaskFilterTab = 'today' | 'upcoming' | 'all' | 'completed';

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#6B7280',
  medium: '#2563EB',
  high: '#D97706',
  urgent: '#DC2626',
};

export const TasksView: React.FC = () => {
  const {
    tasks,
    events,
    preferences,
    openTaskModal,
    createTask,
    updateTask,
    deleteTask,
    pushToast,
  } = useEkaStore();

  const [tab, setTab] = useState<TaskFilterTab>('today');
  const [quickTitle, setQuickTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayYmd = ymdFromDateInTz(new Date(), preferences.timezone);

  const filteredTasks = useMemo(() => {
    if (tab === 'completed') {
      return tasks.filter((t) => t.status === 'completed');
    }
    const open = tasks.filter((t) => t.status !== 'completed');
    if (tab === 'today') {
      return open.filter((t) => !t.dueDate || t.dueDate <= todayYmd);
    }
    if (tab === 'upcoming') {
      return open.filter((t) => t.dueDate && t.dueDate > todayYmd);
    }
    return open;
  }, [tasks, tab, todayYmd]);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await createTask({
      title: quickTitle.trim(),
      dueDate: tab === 'upcoming' ? addDaysToYmd(todayYmd, 1) : todayYmd,
      priority: 'medium',
      status: 'not_started',
      category: 'Inbox',
    });
    setQuickTitle('');
  };

  const handleRescheduleTomorrow = async (task: Task) => {
    const base = task.dueDate && task.dueDate >= todayYmd ? task.dueDate : todayYmd;
    const nextDate = addDaysToYmd(base, 1);
    await updateTask(task.id, { dueDate: nextDate });
    pushToast({
      tone: 'info',
      title: 'Rescheduled',
      detail: `Moved to ${formatYmdByPreference(nextDate, preferences.dateFormat)}`,
    });
  };

  const eventTitleMap = useMemo(
    () => new Map(events.map((e) => [e.id, e.title])),
    [events],
  );

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <GlideTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'all', label: 'All Open' },
              { value: 'completed', label: 'Completed' },
            ]}
          />

          <button
            type="button"
            onClick={() => openTaskModal(null)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-white cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </button>
        </div>

        {tab !== 'completed' && (
          <form onSubmit={(e) => void handleQuickCreate(e)} className="flex gap-2">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={`Add a task to ${tab === 'upcoming' ? 'Tomorrow' : 'Today'}…`}
              className="flex-1 rounded-xl border px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            <button
              type="submit"
              className="rounded-xl border px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
            >
              Add Task
            </button>
          </form>
        )}

        {filteredTasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" />}
            title={tab === 'completed' ? 'No completed tasks yet' : 'Nothing queued in this view'}
            description={
              tab === 'completed'
                ? 'Completed tasks stay recorded here so you can reopen or review them anytime.'
                : 'Add a quick task above or open the full task editor to set priority, reminders, and event links.'
            }
          />
        ) : (
          <div className="space-y-2">
            {filteredTasks.map((task) => {
              const isCompleted = task.status === 'completed';
              const isOverdue = !isCompleted && Boolean(task.dueDate && task.dueDate < todayYmd);
              const linkedTitle = task.linkedEventId ? eventTitleMap.get(task.linkedEventId) : null;

              return (
                <div
                  key={task.id}
                  className="group flex items-start justify-between gap-3 rounded-xl border px-4 py-3 transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      aria-label={isCompleted ? 'Reopen task' : 'Complete task'}
                      onClick={() =>
                        void updateTask(task.id, {
                          status: isCompleted ? 'not_started' : 'completed',
                        })
                      }
                      className="mt-0.5 shrink-0 cursor-pointer"
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-4.5 w-4.5 text-[var(--success)]" />
                      ) : (
                        <Circle
                          className="h-4.5 w-4.5"
                          style={{ color: PRIORITY_COLORS[task.priority] }}
                        />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[13.5px] font-medium ${
                            isCompleted
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                          style={{
                            backgroundColor: `${PRIORITY_COLORS[task.priority]}1A`,
                            color: PRIORITY_COLORS[task.priority],
                          }}
                        >
                          {task.priority}
                        </span>
                        {task.status === 'in_progress' && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            In progress
                          </span>
                        )}
                        <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)]">
                          {task.category}
                        </span>
                      </div>

                      {task.description && (
                        <p className="mt-1 line-clamp-2 text-[12px] text-[var(--text-secondary)]">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {task.dueDate && (
                          <span style={{ color: isOverdue ? 'var(--danger)' : undefined }}>
                            {isOverdue ? 'Overdue · ' : 'Due '}
                            {formatYmdByPreference(task.dueDate, preferences.dateFormat)}
                            {task.dueTime ? ` at ${task.dueTime}` : ''}
                          </span>
                        )}
                        {linkedTitle && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            Linked: {linkedTitle}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isCompleted ? (
                      <button
                        type="button"
                        title="Reschedule +1 day"
                        onClick={() => void handleRescheduleTomorrow(task)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        title="Reopen task"
                        onClick={() => void updateTask(task.id, { status: 'not_started' })}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      title="Edit task"
                      onClick={() => openTaskModal(task)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId === task.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTask(task.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--danger)' }}
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        title="Delete task"
                        onClick={() => setConfirmDeleteId(task.id)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
