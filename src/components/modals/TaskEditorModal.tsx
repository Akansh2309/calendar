import React, { useEffect, useState } from 'react';
import { Bell, Calendar as CalendarIcon } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { ProgressMorphButton } from '@/components/motion/TactilePrimitives';
import { useEkaStore } from '@/store/useEkaStore';
import type { TaskPriority, TaskStatus } from '@shared/types';

export const TaskEditorModal: React.FC = () => {
  const {
    taskModalOpen,
    editingTask,
    closeTaskModal,
    events,
    createTask,
    updateTask,
    pushToast,
  } = useEkaStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('not_started');
  const [category, setCategory] = useState('Inbox');
  const [linkedEventId, setLinkedEventId] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!taskModalOpen) return;
    setErrorMsg(null);
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setDueDate(editingTask.dueDate ?? '');
      setDueTime(editingTask.dueTime ?? '');
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setCategory(editingTask.category);
      setLinkedEventId(editingTask.linkedEventId ?? '');
      setReminderMinutes(editingTask.reminders[0]?.offsetMinutes ?? null);
    } else {
      setTitle('');
      setDescription('');
      setDueDate('');
      setDueTime('');
      setPriority('medium');
      setStatus('not_started');
      setCategory('Inbox');
      setLinkedEventId('');
      setReminderMinutes(null);
    }
  }, [taskModalOpen, editingTask]);

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      throw new Error('Title required');
    }
    const payload = {
      title: title.trim(),
      description: description.trim(),
      dueDate: dueDate || null,
      dueTime: dueDate && dueTime ? dueTime : null,
      priority,
      status,
      category: category.trim() || 'Inbox',
      linkedEventId: linkedEventId || null,
      reminders:
        dueDate && reminderMinutes !== null
          ? [{ offsetMinutes: reminderMinutes, enabled: true }]
          : [],
    };
    try {
      if (editingTask) {
        await updateTask(editingTask.id, payload);
        pushToast({ tone: 'success', title: 'Task updated' });
      } else {
        await createTask(payload);
      }
      closeTaskModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save task';
      setErrorMsg(msg);
      throw err;
    }
  };

  return (
    <Modal
      open={taskModalOpen}
      onClose={closeTaskModal}
      title={editingTask ? 'Edit Task' : 'New Task'}
      subtitle="Tasks persist in SQLite and support reminders & event links"
      maxWidth="max-w-lg"
    >
      <div className="p-5 space-y-4">
        {errorMsg && (
          <div
            className="rounded-lg border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--danger-soft)',
              borderColor: 'var(--danger)',
              color: 'var(--danger)',
            }}
          >
            {errorMsg}
          </div>
        )}

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task title…"
          autoFocus
          className="w-full rounded-xl border px-3.5 py-2.5 text-[14.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Details or checklist notes…"
          className="w-full rounded-xl border px-3 py-2 text-[12.5px] text-[var(--text-primary)]"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] tabular-nums text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">Due Time (optional)</label>
            <input
              type="time"
              value={dueTime}
              disabled={!dueDate}
              onChange={(e) => setDueTime(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] tabular-nums text-[var(--text-primary)] disabled:opacity-45"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="not_started">Not started</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Inbox"
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
              <Bell className="h-3 w-3" />
              Reminder
            </label>
            <select
              disabled={!dueDate}
              value={reminderMinutes === null ? '' : String(reminderMinutes)}
              onChange={(e) =>
                setReminderMinutes(e.target.value === '' ? null : Number(e.target.value))
              }
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] disabled:opacity-45"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="">No reminder</option>
              <option value="0">At due time</option>
              <option value="15">15 minutes before</option>
              <option value="30">30 minutes before</option>
              <option value="60">1 hour before</option>
              <option value="1440">1 day before</option>
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
              <CalendarIcon className="h-3 w-3" />
              Linked Event
            </label>
            <select
              value={linkedEventId}
              onChange={(e) => setLinkedEventId(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="">None</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t pt-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={closeTaskModal}
            className="rounded-lg border px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Cancel
          </button>
          <ProgressMorphButton
            label={editingTask ? 'Save Task' : 'Create Task'}
            loadingLabel="Saving…"
            successLabel="Saved"
            onClick={handleSave}
          />
        </div>
      </div>
    </Modal>
  );
};
