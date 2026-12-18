import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Calendar as CalendarIcon, Link2, MapPin, Plus, Repeat, Trash2, X } from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { GlideTabs, ProgressMorphButton, SquashToggle } from '@/components/motion/TactilePrimitives';
import type {
  RecurrenceEditScope,
  RecurrenceEndType,
  RecurrenceFrequency,
} from '@shared/types';
import {
  formatYmd,
  getZonedParts,
  parseYmd,
  ymdFromDateInTz,
  zonedPartsToUtcDate,
} from '@shared/dates';

const REMINDER_PRESETS = [
  { label: 'At time of event', minutes: 0 },
  { label: '5 minutes before', minutes: 5 },
  { label: '15 minutes before', minutes: 15 },
  { label: '30 minutes before', minutes: 30 },
  { label: '1 hour before', minutes: 60 },
  { label: '1 day before', minutes: 1440 },
];

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SWATCHES = ['#2563EB', '#6366F1', '#059669', '#D97706', '#DC2626', '#0891B2', '#7C3AED'];

export const EventModal: React.FC = () => {
  const {
    eventModalOpen,
    eventDraft,
    closeEventModal,
    calendars,
    events,
    preferences,
    createEvent,
    updateEvent,
    pushToast,
  } = useEkaStore();

  const tz = preferences.timezone;
  const editableCalendars = useMemo(
    () => calendars.filter((c) => !c.readOnly),
    [calendars],
  );

  const editingMaster = useMemo(
    () => (eventDraft?.id ? events.find((e) => e.id === eventDraft.id) ?? null : null),
    [eventDraft, events],
  );

  const [title, setTitle] = useState('');
  const [calendarId, setCalendarId] = useState(preferences.defaultCalendarId);
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string | null>(null);

  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('weekly');
  const [interval, setInterval] = useState(1);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [endType, setEndType] = useState<RecurrenceEndType>('never');
  const [untilDate, setUntilDate] = useState('');
  const [count, setCount] = useState(10);

  const [reminders, setReminders] = useState<number[]>([]);
  const [customReminderMin, setCustomReminderMin] = useState('10');
  const [scope, setScope] = useState<RecurrenceEditScope>('this');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!eventModalOpen) return;
    setFormError(null);

    if (editingMaster) {
      const sIso = eventDraft?.startAt ?? editingMaster.startAt;
      const eIso = eventDraft?.endAt ?? editingMaster.endAt;
      const sParts = getZonedParts(sIso, editingMaster.timezone || tz);
      const eParts = getZonedParts(eIso, editingMaster.timezone || tz);

      setTitle(eventDraft?.title ?? editingMaster.title);
      setCalendarId(eventDraft?.calendarId ?? editingMaster.calendarId);
      setAllDay(eventDraft?.allDay ?? editingMaster.allDay);
      setStartDate(formatYmd(sParts.year, sParts.month, sParts.day));
      setStartTime(`${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}`);
      setEndDate(formatYmd(eParts.year, eParts.month, eParts.day));
      setEndTime(`${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')}`);
      setLocation(eventDraft?.location ?? editingMaster.location);
      setUrl(eventDraft?.url ?? editingMaster.url);
      setDescription(eventDraft?.description ?? editingMaster.description);
      setColor(eventDraft?.color !== undefined ? eventDraft.color : editingMaster.color);

      if (editingMaster.recurrenceRule) {
        setRepeatEnabled(true);
        setFrequency(editingMaster.recurrenceRule.frequency);
        setInterval(editingMaster.recurrenceRule.interval);
        setWeekdays(editingMaster.recurrenceRule.weekdays);
        setEndType(editingMaster.recurrenceRule.endType);
        setUntilDate(editingMaster.recurrenceRule.untilDate ?? '');
        setCount(editingMaster.recurrenceRule.count ?? 10);
      } else {
        setRepeatEnabled(false);
        setFrequency('weekly');
        setInterval(1);
        setWeekdays([sParts.weekday]);
        setEndType('never');
        setUntilDate('');
        setCount(10);
      }
      setReminders(editingMaster.reminders.filter((r) => r.enabled).map((r) => r.offsetMinutes));
      setScope(editingMaster.recurrenceRule ? 'this' : 'entire_series');
      return;
    }

    // Creating new event
    const baseYmd = eventDraft?.initialDate ?? ymdFromDateInTz(new Date(), tz);
    const baseParts = parseYmd(baseYmd);
    const startUtc = eventDraft?.startAt
      ? new Date(eventDraft.startAt)
      : zonedPartsToUtcDate({ ...baseParts, hour: 9, minute: 0, second: 0 }, tz);
    const endUtc = eventDraft?.endAt
      ? new Date(eventDraft.endAt)
      : new Date(startUtc.getTime() + preferences.defaultEventDurationMinutes * 60_000);

    const sParts = getZonedParts(startUtc, tz);
    const eParts = getZonedParts(endUtc, tz);

    setTitle(eventDraft?.title ?? '');
    setCalendarId(
      editableCalendars.find((c) => c.id === preferences.defaultCalendarId)?.id ??
        editableCalendars[0]?.id ??
        'cal-personal',
    );
    setAllDay(eventDraft?.allDay ?? false);
    setStartDate(formatYmd(sParts.year, sParts.month, sParts.day));
    setStartTime(`${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}`);
    setEndDate(formatYmd(eParts.year, eParts.month, eParts.day));
    setEndTime(`${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')}`);
    setLocation('');
    setUrl('');
    setDescription('');
    setColor(null);
    setRepeatEnabled(false);
    setFrequency('weekly');
    setInterval(1);
    setWeekdays([sParts.weekday]);
    setEndType('never');
    setUntilDate('');
    setCount(10);
    setReminders(
      preferences.defaultReminderMinutes !== null ? [preferences.defaultReminderMinutes] : [],
    );
    setScope('entire_series');
  }, [eventModalOpen, editingMaster, eventDraft, tz, editableCalendars, preferences]);

  const handleSave = async () => {
    setFormError(null);
    if (!title.trim()) {
      setFormError('Please enter an event title.');
      throw new Error('Title required');
    }
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) {
      setFormError('Event link must start with http:// or https://');
      throw new Error('Invalid URL');
    }

    const sYmd = parseYmd(startDate);
    const eYmd = parseYmd(endDate);
    const [sh, sm] = (allDay ? '00:00' : startTime).split(':').map(Number);
    const [eh, em] = (allDay ? '23:59' : endTime).split(':').map(Number);

    const startUtc = zonedPartsToUtcDate(
      { year: sYmd.year, month: sYmd.month, day: sYmd.day, hour: sh || 0, minute: sm || 0, second: 0 },
      tz,
    );
    const endUtc = zonedPartsToUtcDate(
      {
        year: eYmd.year,
        month: eYmd.month,
        day: eYmd.day,
        hour: eh ?? 23,
        minute: em ?? 59,
        second: allDay ? 59 : 0,
      },
      tz,
    );

    if (endUtc.getTime() < startUtc.getTime()) {
      setFormError('End date and time cannot be earlier than start date and time.');
      throw new Error('Invalid range');
    }

    if (repeatEnabled && endType === 'until' && !untilDate) {
      setFormError('Please choose an end date for the repeating rule.');
      throw new Error('Missing untilDate');
    }

    const payload = {
      calendarId,
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      url: url.trim(),
      startAt: startUtc.toISOString(),
      endAt: endUtc.toISOString(),
      allDay,
      timezone: editingMaster?.timezone || tz,
      color,
      status: 'confirmed' as const,
      recurrenceRule:
        repeatEnabled && (!editingMaster || scope !== 'this')
          ? {
              frequency,
              interval: Math.max(1, interval),
              weekdays: frequency === 'weekly' ? weekdays : [],
              monthDay: frequency === 'monthly' ? sYmd.day : null,
              endType,
              untilDate: endType === 'until' ? untilDate : null,
              count: endType === 'count' ? Math.max(1, count) : null,
            }
          : null,
      reminders: reminders.map((offsetMinutes) => ({ offsetMinutes, enabled: true })),
    };

    try {
      if (editingMaster) {
        await updateEvent(editingMaster.id, payload, scope, eventDraft?.occurrenceKey);
      } else {
        await createEvent(payload);
      }
      closeEventModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save event';
      setFormError(msg);
      pushToast({ tone: 'error', title: 'Could not save event', detail: msg });
      throw err;
    }
  };

  const toggleWeekday = (wd: number) => {
    setWeekdays((prev) =>
      prev.includes(wd) ? (prev.length > 1 ? prev.filter((x) => x !== wd) : prev) : [...prev, wd].sort(),
    );
  };

  const toggleReminder = (minutes: number) => {
    setReminders((prev) =>
      prev.includes(minutes) ? prev.filter((m) => m !== minutes) : [...prev, minutes].sort((a, b) => a - b),
    );
  };

  return (
    <AnimatePresence>
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeEventModal}
            className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-label={editingMaster ? 'Edit Event' : 'New Event'}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
            className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {editingMaster ? 'Edit Event' : 'New Event'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEventModal}
                aria-label="Close event editor"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-5 space-y-4">
              {formError && (
                <div
                  className="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  {formError}
                </div>
              )}

              {/* Recurring Edit Scope Selector */}
              {editingMaster?.recurrenceRule && (
                <div
                  className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--bg-chrome)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Apply changes to:
                  </span>
                  <GlideTabs
                    size="sm"
                    value={scope}
                    onChange={setScope}
                    options={[
                      { value: 'this', label: 'This event' },
                      { value: 'this_and_following', label: 'This & following' },
                      { value: 'entire_series', label: 'Entire series' },
                    ]}
                  />
                </div>
              )}

              {/* Title & Calendar */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Title
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Meeting, focus block, appointment…"
                    className="w-full rounded-lg border px-3 py-2 text-[13.5px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[var(--text-secondary)]">
                    Calendar
                  </label>
                  <select
                    value={calendarId}
                    onChange={(e) => setCalendarId(e.target.value)}
                    className="w-full rounded-lg border px-2.5 py-2 text-[13px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    {editableCalendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* All-day Toggle + Date/Time */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-chrome)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    All-day event
                  </span>
                  <SquashToggle checked={allDay} onChange={setAllDay} ariaLabel="All-day event" />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Start date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (endDate < e.target.value) setEndDate(e.target.value);
                      }}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                  </div>
                  {!allDay && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Start time</label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">End date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                  </div>
                  {!allDay && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">End time</label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Timezone: {tz}</div>
              </div>

              {/* Location, URL, Color */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-secondary)]">
                    <MapPin className="h-3 w-3" /> Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Room, address, or video call"
                    className="w-full rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-secondary)]">
                    <Link2 className="h-3 w-3" /> Link (URL)
                  </label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border px-3 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
              </div>

              {/* Display Color Override */}
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Color override
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setColor(null)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] cursor-pointer ${
                      color === null ? 'font-semibold text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                    style={{ borderColor: color === null ? 'var(--accent)' : 'var(--border-hairline)' }}
                  >
                    Calendar default
                  </button>
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColor(hex)}
                      aria-label={`Color ${hex}`}
                      className="h-5 w-5 rounded-full cursor-pointer"
                      style={{
                        backgroundColor: hex,
                        boxShadow:
                          color === hex
                            ? '0 0 0 2px var(--bg-elevated), 0 0 0 3.5px var(--text-primary)'
                            : undefined,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Recurrence Rule */}
              {(!editingMaster || scope !== 'this') && (
                <div
                  className="rounded-xl border p-3.5 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-chrome)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-primary)]">
                      <Repeat className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Repeat event
                    </span>
                    <SquashToggle
                      checked={repeatEnabled}
                      onChange={setRepeatEnabled}
                      ariaLabel="Repeat event"
                    />
                  </div>

                  {repeatEnabled && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                            Frequency
                          </label>
                          <select
                            value={frequency}
                            onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                            className="w-full rounded-lg border px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                            Every N {frequency === 'daily' ? 'days' : frequency === 'weekly' ? 'weeks' : frequency === 'monthly' ? 'months' : 'years'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={interval}
                            onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          />
                        </div>
                      </div>

                      {frequency === 'weekly' && (
                        <div>
                          <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                            Repeat on days
                          </label>
                          <div className="flex gap-1.5">
                            {WEEKDAYS.map((lbl, idx) => {
                              const active = weekdays.includes(idx);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => toggleWeekday(idx)}
                                  className="h-7 w-7 rounded-full text-[11px] font-semibold transition-colors cursor-pointer"
                                  style={{
                                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-canvas)',
                                    color: active ? '#ffffff' : 'var(--text-secondary)',
                                    border: '1px solid var(--border-hairline)',
                                  }}
                                >
                                  {lbl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Ends</label>
                          <select
                            value={endType}
                            onChange={(e) => setEndType(e.target.value as RecurrenceEndType)}
                            className="w-full rounded-lg border px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            <option value="never">Never</option>
                            <option value="until">On date</option>
                            <option value="count">After occurrences</option>
                          </select>
                        </div>
                        {endType === 'until' && (
                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Until date
                            </label>
                            <input
                              type="date"
                              value={untilDate}
                              onChange={(e) => setUntilDate(e.target.value)}
                              className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-hairline)',
                              }}
                            />
                          </div>
                        )}
                        {endType === 'count' && (
                          <div>
                            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                              Occurrences
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={count}
                              onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                              className="w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-hairline)',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Reminders */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-chrome)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-primary)]">
                    <Bell className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Reminders
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={40320}
                      value={customReminderMin}
                      onChange={(e) => setCustomReminderMin(e.target.value)}
                      className="w-16 rounded-md border px-2 py-0.5 text-xs tabular-nums text-[var(--text-primary)]"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.max(0, Number.parseInt(customReminderMin, 10) || 0);
                        if (!reminders.includes(val)) toggleReminder(val);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <Plus className="h-3 w-3" /> min
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REMINDER_PRESETS.map((p) => {
                    const active = reminders.includes(p.minutes);
                    return (
                      <button
                        key={p.minutes}
                        type="button"
                        onClick={() => toggleReminder(p.minutes)}
                        className="rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                  {reminders
                    .filter((m) => !REMINDER_PRESETS.some((p) => p.minutes === m))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleReminder(custom)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        <span>{custom} min before</span>
                        <Trash2 className="h-3 w-3" />
                      </button>
                    ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="mb-1 block text-[11.5px] font-medium text-[var(--text-secondary)]">
                  Description / Agenda
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Notes, agenda, or context…"
                  className="w-full rounded-lg border px-3 py-2 text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
            </div>

            {/* Footer */}
            <div
              className="flex items-center justify-end gap-2.5 border-t px-5 py-3.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={closeEventModal}
                className="h-9 rounded-lg border px-3.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Cancel
              </button>
              <ProgressMorphButton
                label={editingMaster ? 'Save Changes' : 'Create Event'}
                loadingLabel="Saving…"
                successLabel="Saved"
                onClick={handleSave}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
