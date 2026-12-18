import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, Star, Trash2, X } from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { ProgressMorphButton, SquashToggle } from '@/components/motion/TactilePrimitives';

const PALETTE = [
  '#2563EB',
  '#6366F1',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0891B2',
  '#7C3AED',
  '#DB2777',
];

export const CalendarManagerModal: React.FC = () => {
  const {
    calendarManagerOpen,
    setCalendarManagerOpen,
    calendars,
    createCalendar,
    updateCalendar,
    deleteCalendar,
    pushToast,
  } = useEkaStore();

  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]);
  const [description, setDescription] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!name.trim()) {
      pushToast({ tone: 'error', title: 'Calendar name is required' });
      throw new Error('Name required');
    }
    await createCalendar({ name: name.trim(), color, description: description.trim() });
    setName('');
    setDescription('');
  };

  return (
    <AnimatePresence>
      {calendarManagerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCalendarManagerOpen(false)}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-label="Manage Calendars"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Manage Calendars
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Organize local schedules and visibility
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCalendarManagerOpen(false)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto divide-y px-5" style={{ borderColor: 'var(--border-hairline)' }}>
              {calendars.map((cal) => {
                const isConfirming = confirmDeleteId === cal.id;
                const localCount = calendars.filter((c) => c.source === 'local').length;
                const canDelete = cal.source === 'macos' || localCount > 1;
                return (
                  <div key={cal.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cal.color }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {cal.name}
                          </span>
                          {cal.isDefault && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              Default
                            </span>
                          )}
                          {cal.source === 'macos' && (
                            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                              macOS
                            </span>
                          )}
                        </div>
                        {cal.description && (
                          <p className="truncate text-[11px] text-[var(--text-muted)]">
                            {cal.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!cal.isDefault && cal.source === 'local' && (
                        <button
                          type="button"
                          onClick={() => void updateCalendar(cal.id, { isDefault: true })}
                          title="Set as default calendar"
                          className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <SquashToggle
                        checked={cal.isVisible}
                        ariaLabel={`Toggle ${cal.name}`}
                        onChange={(v) => void updateCalendar(cal.id, { isVisible: v })}
                      />
                      {canDelete && (
                        isConfirming ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteCalendar(cal.id);
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                            style={{ backgroundColor: 'var(--danger)' }}
                          >
                            <Check className="h-3 w-3" />
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(cal.id)}
                            title="Delete calendar"
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className="border-t p-5 space-y-3"
              style={{
                backgroundColor: 'var(--bg-chrome)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                Add New Local Calendar
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Calendar name (e.g. Health, Study)"
                  className="flex-1 rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <ProgressMorphButton
                  label="Create"
                  loadingLabel="Saving…"
                  successLabel="Added"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleCreate}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional short description"
                  className="flex-1 rounded-lg border px-3 py-1.5 text-[12px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <div className="flex items-center gap-1.5">
                  {PALETTE.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Select color ${swatch}`}
                      className="h-5 w-5 rounded-full transition-transform cursor-pointer"
                      style={{
                        backgroundColor: swatch,
                        transform: color === swatch ? 'scale(1.18)' : 'scale(1)',
                        boxShadow: color === swatch ? '0 0 0 2px var(--bg-chrome), 0 0 0 3.5px var(--text-primary)' : undefined,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
