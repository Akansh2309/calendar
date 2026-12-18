import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Calendar as CalendarIcon,
  CheckSquare,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  MapPin,
  Repeat,
  Share,
  Trash2,
  X,
} from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { describeRecurrenceRule } from '@shared/recurrence';
import { formatDateTimeInTz } from '@shared/dates';
import { getEkaBridge } from '@/lib/bridge';
import type { MacOSCalendarSummary, RecurrenceEditScope } from '@shared/types';
import { ProgressMorphButton } from '@/components/motion/TactilePrimitives';

export const EventDetailDrawer: React.FC = () => {
  const {
    selectedOccurrence,
    setSelectedOccurrence,
    calendars,
    tasks,
    notes,
    preferences,
    integrations,
    openEventModal,
    deleteEvent,
    duplicateEvent,
    createNote,
    setSelectedNoteId,
    setActiveSection,
    pushToast,
  } = useEkaStore();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteScope, setDeleteScope] = useState<RecurrenceEditScope>('this');
  const [macCalendars, setMacCalendars] = useState<MacOSCalendarSummary[]>([]);
  const [selectedMacCalId, setSelectedMacCalId] = useState('');
  const [showMacExport, setShowMacExport] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setShowMacExport(false);
    if (selectedOccurrence?.isRecurring) {
      setDeleteScope('this');
    } else {
      setDeleteScope('entire_series');
    }
  }, [selectedOccurrence]);

  const calendar = selectedOccurrence
    ? calendars.find((c) => c.id === selectedOccurrence.calendarId)
    : null;

  const linkedTasks = selectedOccurrence
    ? tasks.filter((t) => t.linkedEventId === selectedOccurrence.eventId)
    : [];
  const linkedNotes = selectedOccurrence
    ? notes.filter((n) => n.linkedEventId === selectedOccurrence.eventId)
    : [];

  const handleOpenMacExport = async () => {
    if (integrations.macos_eventkit.permissionStatus !== 'authorized') {
      pushToast({
        tone: 'info',
        title: 'macOS Calendar not connected',
        detail: 'Enable Calendar access in Settings → macOS Integration first.',
      });
      return;
    }
    try {
      const list = (await getEkaBridge().listMacOsCalendars()).filter(
        (c) => c.allowsContentModifications,
      );
      setMacCalendars(list);
      setSelectedMacCalId(list[0]?.externalId ?? '');
      setShowMacExport(true);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not load macOS calendars',
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleExportToMac = async () => {
    if (!selectedOccurrence || !selectedMacCalId) return;
    await getEkaBridge().exportEventToMacOsCalendar({
      eventId: selectedOccurrence.eventId,
      targetMacCalendarId: selectedMacCalId,
    });
    pushToast({ tone: 'success', title: 'Exported event to Apple Calendar' });
    setShowMacExport(false);
  };

  return (
    <AnimatePresence>
      {selectedOccurrence && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedOccurrence(null)}
            className="fixed inset-0 bg-black/20"
          />
          <motion.aside
            initial={{ x: 380, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 380, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: selectedOccurrence.color }}
                />
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {calendar?.name ?? 'Calendar'}
                </span>
                {selectedOccurrence.readOnly && (
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                    Read-only
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedOccurrence(null)}
                aria-label="Close details"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div>
                <h2 className="text-lg font-semibold leading-snug text-[var(--text-primary)]">
                  {selectedOccurrence.title}
                </h2>
                <div className="mt-2 flex items-center gap-2 text-[13px] text-[var(--text-secondary)] tabular-nums">
                  <CalendarIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <div>
                    <div>
                      {formatDateTimeInTz(
                        selectedOccurrence.startAt,
                        preferences.timezone,
                        preferences.dateFormat,
                        preferences.timeFormat,
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      to{' '}
                      {formatDateTimeInTz(
                        selectedOccurrence.endAt,
                        preferences.timezone,
                        preferences.dateFormat,
                        preferences.timeFormat,
                      )}{' '}
                      ({preferences.timezone})
                    </div>
                  </div>
                </div>
              </div>

              {selectedOccurrence.isRecurring && (
                <div className="flex items-center gap-2.5 text-[13px] text-[var(--text-secondary)]">
                  <Repeat className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span>{describeRecurrenceRule(selectedOccurrence.recurrenceRule)}</span>
                </div>
              )}

              {selectedOccurrence.location && (
                <div className="flex items-center gap-2.5 text-[13px] text-[var(--text-secondary)]">
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <span>{selectedOccurrence.location}</span>
                </div>
              )}

              {selectedOccurrence.url && (
                <div className="flex items-center gap-2.5 text-[13px]">
                  <ExternalLink className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <a
                    href={selectedOccurrence.url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-[var(--accent)] hover:underline"
                  >
                    {selectedOccurrence.url}
                  </a>
                </div>
              )}

              {selectedOccurrence.reminders.length > 0 && (
                <div className="flex items-start gap-2.5 text-[13px] text-[var(--text-secondary)]">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  <div className="flex flex-wrap gap-1.5">
                    {selectedOccurrence.reminders.map((r) => (
                      <span
                        key={r.id}
                        className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-xs"
                      >
                        {r.offsetMinutes === 0 ? 'At event time' : `${r.offsetMinutes} min before`}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedOccurrence.description && (
                <div
                  className="rounded-xl border p-3.5 text-[13px] leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]"
                  style={{
                    backgroundColor: 'var(--bg-chrome)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {selectedOccurrence.description}
                </div>
              )}

              {/* Linked Tasks & Notes */}
              <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Linked Notes & Tasks
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const note = await createNote({
                        title: `Notes: ${selectedOccurrence.title}`,
                        body: '',
                        linkedEventId: selectedOccurrence.eventId,
                      });
                      setSelectedOccurrence(null);
                      setSelectedNoteId(note.id);
                      setActiveSection('notes');
                    }}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    + Add Linked Note
                  </button>
                </div>

                {linkedNotes.length === 0 && linkedTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No notes or tasks linked to this event yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {linkedNotes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setSelectedOccurrence(null);
                          setSelectedNoteId(n.id);
                          setActiveSection('notes');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">{n.title}</span>
                      </button>
                    ))}
                    {linkedTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedOccurrence(null);
                          setActiveSection('tasks');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-[var(--success)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">{t.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional macOS Calendar Export */}
              {showMacExport && (
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-chrome)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Export to Apple Calendar
                  </div>
                  {macCalendars.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No writable Apple Calendars found.
                    </p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedMacCalId}
                        onChange={(e) => setSelectedMacCalId(e.target.value)}
                        className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        {macCalendars.map((c) => (
                          <option key={c.externalId} value={c.externalId}>
                            {c.title} ({c.sourceTitle})
                          </option>
                        ))}
                      </select>
                      <ProgressMorphButton
                        label="Export"
                        loadingLabel="Exporting…"
                        successLabel="Exported"
                        onClick={handleExportToMac}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Confirm Delete */}
              {confirmDelete && (
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                  }}
                >
                  <div className="text-xs font-semibold text-[var(--danger)]">
                    Confirm Event Deletion
                  </div>
                  {selectedOccurrence.isRecurring && (
                    <div className="space-y-1">
                      {(
                        [
                          ['this', 'Delete only this occurrence'],
                          ['this_and_following', 'Delete this and following occurrences'],
                          ['entire_series', 'Delete the entire recurring series'],
                        ] as Array<[RecurrenceEditScope, string]>
                      ).map(([val, lbl]) => (
                        <label
                          key={val}
                          className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer"
                        >
                          <input
                            type="radio"
                            name="delete-scope"
                            checked={deleteScope === val}
                            onChange={() => setDeleteScope(val)}
                          />
                          <span>{lbl}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteEvent(
                          selectedOccurrence.eventId,
                          deleteScope,
                          selectedOccurrence.occurrenceKey,
                        )
                      }
                      className="rounded-lg px-3 py-1 text-xs font-medium text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--danger)' }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div
              className="flex items-center justify-between border-t px-5 py-3.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-1.5">
                {!selectedOccurrence.readOnly && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleOpenMacExport()}
                  title="Export to Apple Calendar"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Share className="h-3.5 w-3.5" />
                  Apple Cal
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void duplicateEvent(selectedOccurrence.eventId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  Duplicate
                </button>
                {!selectedOccurrence.readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const occ = selectedOccurrence;
                      setSelectedOccurrence(null);
                      openEventModal({
                        id: occ.eventId,
                        occurrenceKey: occ.occurrenceKey,
                        isRecurring: occ.isRecurring,
                        calendarId: occ.calendarId,
                        title: occ.title,
                        description: occ.description,
                        location: occ.location,
                        url: occ.url,
                        startAt: occ.startAt,
                        endAt: occ.endAt,
                        allDay: occ.allDay,
                        color: occ.color,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
