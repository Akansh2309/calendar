import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  FileText,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { EmptyState } from '@/components/ui/EmptyState';

export const NotesView: React.FC = () => {
  const {
    notes,
    events,
    tasks,
    selectedNoteId,
    setSelectedNoteId,
    createNote,
    updateNote,
    deleteNote,
  } = useEkaStore();

  const [filter, setFilter] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [linkedEventId, setLinkedEventId] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const timerRef = useRef<number | null>(null);
  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? notes[0] ?? null,
    [notes, selectedNoteId],
  );

  useEffect(() => {
    setConfirmDelete(false);
    if (!activeNote) {
      setTitle('');
      setBody('');
      setLinkedEventId('');
      setLinkedTaskId('');
      setSaveState('saved');
      return;
    }
    setTitle(activeNote.title);
    setBody(activeNote.body);
    setLinkedEventId(activeNote.linkedEventId ?? '');
    setLinkedTaskId(activeNote.linkedTaskId ?? '');
    setSaveState('saved');
  }, [activeNote?.id]);

  // Flush pending autosave on note switch or unmount
  const flushSave = async (
    noteId: string,
    patch: { title: string; body: string; linkedEventId: string | null; linkedTaskId: string | null },
  ) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSaveState('saving');
    try {
      await updateNote(noteId, patch);
      setSaveState('saved');
    } catch {
      setSaveState('dirty');
    }
  };

  const scheduleAutosave = (
    nextTitle: string,
    nextBody: string,
    nextEventId: string,
    nextTaskId: string,
  ) => {
    if (!activeNote) return;
    setSaveState('dirty');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const noteId = activeNote.id;
    timerRef.current = window.setTimeout(() => {
      void flushSave(noteId, {
        title: nextTitle,
        body: nextBody,
        linkedEventId: nextEventId || null,
        linkedTaskId: nextTaskId || null,
      });
    }, 550);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const filteredNotes = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q),
    );
  }, [notes, filter]);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Note List */}
      <div
        className="flex w-72 shrink-0 flex-col border-r"
        style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="p-3 space-y-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter notes…"
                className="w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
            </div>
            <button
              type="button"
              onClick={() => void createNote({ title: 'Untitled note', body: '' })}
              title="New Note"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredNotes.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
              {notes.length === 0 ? 'No notes yet.' : 'No matching notes.'}
            </div>
          ) : (
            filteredNotes.map((n) => {
              const selected = activeNote?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNoteId(n.id)}
                  className="block w-full rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected ? 'var(--bg-elevated)' : 'transparent',
                    boxShadow: selected ? 'var(--shadow-sm)' : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                      {n.title}
                    </span>
                    {n.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--accent)]" />}
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-secondary)]">
                    {n.body || 'Empty note'}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Note Editor */}
      <div className="flex flex-1 flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        {!activeNote ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Select or create a note"
              description="Notes autosave locally in SQLite and can be linked directly to events or tasks."
              action={
                <button
                  type="button"
                  onClick={() => void createNote({ title: 'Untitled note', body: '' })}
                  className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  Create Note
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* Editor Toolbar */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
                {saveState === 'saving' ? (
                  <span>Saving…</span>
                ) : saveState === 'dirty' ? (
                  <span className="text-[var(--warning)]">Unsaved changes</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[var(--success)]">
                    <Check className="h-3 w-3" />
                    Saved locally
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-medium cursor-pointer"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: activeNote.pinned ? 'var(--accent)' : 'var(--text-secondary)',
                    backgroundColor: activeNote.pinned ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  <Pin className="h-3.5 w-3.5" />
                  {activeNote.pinned ? 'Pinned' : 'Pin'}
                </button>

                {confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void deleteNote(activeNote.id)}
                      className="rounded-lg px-2.5 py-1 text-[12px] font-medium text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--danger)' }}
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border px-2.5 py-1 text-[12px] cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    aria-label="Delete note"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Links Bar */}
            <div
              className="flex flex-wrap items-center gap-3 border-b px-6 py-2.5 text-[12px]"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-chrome)' }}
            >
              <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <CalendarIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Event:</span>
                <select
                  value={linkedEventId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLinkedEventId(v);
                    void flushSave(activeNote.id, {
                      title,
                      body,
                      linkedEventId: v || null,
                      linkedTaskId: linkedTaskId || null,
                    });
                  }}
                  className="rounded-md border px-2 py-1 text-[12px] text-[var(--text-primary)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="">None</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <CheckSquare className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Task:</span>
                <select
                  value={linkedTaskId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setLinkedTaskId(v);
                    void flushSave(activeNote.id, {
                      title,
                      body,
                      linkedEventId: linkedEventId || null,
                      linkedTaskId: v || null,
                    });
                  }}
                  className="rounded-md border px-2 py-1 text-[12px] text-[var(--text-primary)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="">None</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Editor Body */}
            <div className="flex flex-1 flex-col overflow-y-auto px-8 py-6">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  const v = e.target.value;
                  setTitle(v);
                  scheduleAutosave(v, body, linkedEventId, linkedTaskId);
                }}
                onBlur={() => {
                  if (saveState === 'dirty') {
                    void flushSave(activeNote.id, {
                      title,
                      body,
                      linkedEventId: linkedEventId || null,
                      linkedTaskId: linkedTaskId || null,
                    });
                  }
                }}
                placeholder="Note title…"
                className="w-full bg-transparent text-xl font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none"
              />
              <textarea
                value={body}
                onChange={(e) => {
                  const v = e.target.value;
                  setBody(v);
                  scheduleAutosave(title, v, linkedEventId, linkedTaskId);
                }}
                onBlur={() => {
                  if (saveState === 'dirty') {
                    void flushSave(activeNote.id, {
                      title,
                      body,
                      linkedEventId: linkedEventId || null,
                      linkedTaskId: linkedTaskId || null,
                    });
                  }
                }}
                placeholder="Start writing meeting notes, daily reflections, or ideas…"
                className="mt-4 flex-1 resize-none bg-transparent text-[14px] leading-relaxed text-[var(--text-primary)] focus:outline-none"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
