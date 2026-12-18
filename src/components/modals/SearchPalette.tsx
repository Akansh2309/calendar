import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar as CalendarIcon, CheckSquare, FileText, Search, X } from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { GlideTabs } from '@/components/motion/TactilePrimitives';
import { getEkaBridge } from '@/lib/bridge';
import type { SearchResultItem } from '@shared/types';
import { expandEventsInRange } from '@shared/recurrence';
import { addDaysToYmd, parseYmd, ymdFromDateInTz, zonedPartsToUtcDate } from '@shared/dates';

type SearchScope = 'all' | 'event' | 'task' | 'note';

export const SearchPalette: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    events,
    calendars,
    preferences,
    setActiveSection,
    setSelectedDate,
    setCalendarView,
    setSelectedOccurrence,
    setSelectedNoteId,
    openTaskModal,
    tasks,
  } = useEkaStore();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!searchOpen) {
      setQuery('');
      setResults([]);
      setActiveIdx(0);
      return;
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setActiveIdx(0);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await getEkaBridge().search(trimmed);
        if (!cancelled) {
          setResults(res);
          setActiveIdx(0);
          setSearching(false);
        }
      } catch {
        if (!cancelled) setSearching(false);
      }
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, searchOpen]);

  const filtered = useMemo(() => {
    if (scope === 'all') return results;
    return results.filter((r) => r.kind === scope);
  }, [results, scope]);

  const openResult = (item: SearchResultItem) => {
    setSearchOpen(false);
    if (item.kind === 'event') {
      const ev = events.find((e) => e.id === item.id);
      if (ev) {
        const tz = preferences.timezone;
        const ymd = ymdFromDateInTz(ev.startAt, tz);
        setSelectedDate(ymd);
        setCalendarView('day');
        setActiveSection('calendar');
        const pStart = parseYmd(addDaysToYmd(ymd, -1));
        const pEnd = parseYmd(addDaysToYmd(ymd, 30));
        const occs = expandEventsInRange(
          [ev],
          calendars,
          zonedPartsToUtcDate({ ...pStart, hour: 0, minute: 0, second: 0 }, tz).toISOString(),
          zonedPartsToUtcDate({ ...pEnd, hour: 23, minute: 59, second: 59 }, tz).toISOString(),
          { includeHiddenCalendars: true },
        );
        if (occs[0]) setSelectedOccurrence(occs[0]);
      }
      return;
    }
    if (item.kind === 'task') {
      const t = tasks.find((tk) => tk.id === item.id);
      setActiveSection('tasks');
      if (t) openTaskModal(t);
      return;
    }
    setSelectedNoteId(item.id);
    setActiveSection('notes');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setSearchOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      openResult(filtered[activeIdx]);
    }
  };

  return (
    <AnimatePresence>
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-label="Global Search"
            onKeyDown={handleKeyDown}
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            {/* Input Row */}
            <div
              className="flex items-center gap-3 border-b px-4 py-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events, tasks, notes, locations…"
                className="flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scope Filter */}
            <div
              className="flex items-center justify-between border-b px-4 py-2"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-chrome)' }}
            >
              <GlideTabs
                size="sm"
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'event', label: 'Events' },
                  { value: 'task', label: 'Tasks' },
                  { value: 'note', label: 'Notes' },
                ]}
              />
              <span className="text-[11px] text-[var(--text-muted)]">
                ↑↓ navigate · ↵ open · Esc close
              </span>
            </div>

            {/* Results */}
            <div className="max-h-80 overflow-y-auto p-2">
              {!query.trim() ? (
                <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                  Type to search across all locally stored events, tasks, and notes.
                </div>
              ) : searching ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  Searching…
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                  No matches found for “{query}”.
                </div>
              ) : (
                <div className="space-y-1">
                  {filtered.map((item, idx) => {
                    const active = idx === activeIdx;
                    return (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => openResult(item)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              color: item.color ?? 'var(--accent)',
                            }}
                          >
                            {item.kind === 'event' ? (
                              <CalendarIcon className="h-3.5 w-3.5" />
                            ) : item.kind === 'task' ? (
                              <CheckSquare className="h-3.5 w-3.5" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {item.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[var(--text-secondary)]">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[11px] tabular-nums text-[var(--text-muted)]">
                            {item.dateLabel}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                            {item.kind}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
