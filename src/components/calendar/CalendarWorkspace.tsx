import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, MapPin, Plus, Repeat } from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import {
  addDaysToYmd,
  formatHourLabel,
  formatTimeFromParts,
  formatWeekdayLong,
  formatWeekdayShort,
  formatYmdByPreference,
  getIsoWeekNumber,
  getMonthGridYmds,
  getStartOfWeekYmd,
  getZonedParts,
  parseYmd,
  weekdayFromYmd,
  ymdFromDateInTz,
  zonedPartsToUtcDate,
} from '@shared/dates';
import { expandEventsInRange, layoutDayOccurrences } from '@shared/recurrence';
import type { EventOccurrence } from '@shared/types';
import { EmptyState } from '@/components/ui/EmptyState';

const HOUR_HEIGHT = 56;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export const CalendarWorkspace: React.FC = () => {
  const {
    calendarView,
    selectedDate,
    setSelectedDate,
    setCalendarView,
    calendars,
    events,
    preferences,
    setSelectedOccurrence,
    openEventModal,
  } = useEkaStore();

  const tz = preferences.timezone;
  const todayYmd = ymdFromDateInTz(new Date(), tz);
  const [nowTick, setNowTick] = useState(() => new Date());
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if ((calendarView === 'day' || calendarView === 'week') && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
    }
  }, [calendarView]);

  const nowParts = getZonedParts(nowTick, tz);
  const currentMinutes = nowParts.hour * 60 + nowParts.minute;

  const dayColumns = useMemo(() => {
    if (calendarView === 'day') return [selectedDate];
    if (calendarView === 'week') {
      const start = getStartOfWeekYmd(selectedDate, preferences.firstDayOfWeek);
      return Array.from({ length: 7 }, (_, i) => addDaysToYmd(start, i));
    }
    if (calendarView === 'month') {
      const p = parseYmd(selectedDate);
      return getMonthGridYmds(p.year, p.month, preferences.firstDayOfWeek);
    }
    // Agenda: 30 days starting from selectedDate
    return Array.from({ length: 30 }, (_, i) => addDaysToYmd(selectedDate, i));
  }, [calendarView, selectedDate, preferences.firstDayOfWeek]);

  const rangeBounds = useMemo(() => {
    const first = dayColumns[0] ?? selectedDate;
    const last = dayColumns[dayColumns.length - 1] ?? selectedDate;
    const pFirst = parseYmd(first);
    const pLast = parseYmd(last);
    return {
      startIso: zonedPartsToUtcDate(
        { year: pFirst.year, month: pFirst.month, day: pFirst.day, hour: 0, minute: 0, second: 0 },
        tz,
      ).toISOString(),
      endIso: zonedPartsToUtcDate(
        { year: pLast.year, month: pLast.month, day: pLast.day, hour: 23, minute: 59, second: 59 },
        tz,
      ).toISOString(),
    };
  }, [dayColumns, selectedDate, tz]);

  const occurrences = useMemo(
    () => expandEventsInRange(events, calendars, rangeBounds.startIso, rangeBounds.endIso),
    [events, calendars, rangeBounds],
  );

  const occurrencesByDay = useMemo(() => {
    const map = new Map<string, EventOccurrence[]>();
    for (const dayYmd of dayColumns) {
      map.set(dayYmd, []);
    }
    for (const occ of occurrences) {
      const startYmd = ymdFromDateInTz(occ.startAt, tz);
      const endYmd = ymdFromDateInTz(occ.endAt, tz);
      for (const dayYmd of dayColumns) {
        if (dayYmd >= startYmd && dayYmd <= endYmd) {
          map.get(dayYmd)!.push(occ);
        }
      }
    }
    return map;
  }, [occurrences, dayColumns, tz]);

  const handleSlotCreate = (dayYmd: string, hour: number) => {
    const { year, month, day } = parseYmd(dayYmd);
    const startUtc = zonedPartsToUtcDate({ year, month, day, hour, minute: 0, second: 0 }, tz);
    const endUtc = new Date(
      startUtc.getTime() + preferences.defaultEventDurationMinutes * 60_000,
    );
    openEventModal({
      initialDate: dayYmd,
      startAt: startUtc.toISOString(),
      endAt: endUtc.toISOString(),
    });
  };

  if (calendarView === 'month') {
    const selectedParts = parseYmd(selectedDate);
    const weekHeaders = Array.from({ length: 7 }, (_, i) =>
      formatWeekdayShort((preferences.firstDayOfWeek + i) % 7),
    );
    const weeks = Array.from({ length: 6 }, (_, w) => dayColumns.slice(w * 7, w * 7 + 7));

    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div
          className="grid border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-canvas)',
            gridTemplateColumns: preferences.showWeekNumbers
              ? '40px repeat(7, minmax(0, 1fr))'
              : 'repeat(7, minmax(0, 1fr))',
          }}
        >
          {preferences.showWeekNumbers && <div className="py-2 text-center">Wk</div>}
          {weekHeaders.map((w) => (
            <div key={w} className="py-2 text-center">
              {w}
            </div>
          ))}
        </div>

        <div className="grid flex-1 grid-rows-6 overflow-hidden">
          {weeks.map((week, wIdx) => (
            <div
              key={wIdx}
              className="grid border-b last:border-b-0"
              style={{
                borderColor: 'var(--border-hairline)',
                gridTemplateColumns: preferences.showWeekNumbers
                  ? '40px repeat(7, minmax(0, 1fr))'
                  : 'repeat(7, minmax(0, 1fr))',
              }}
            >
              {preferences.showWeekNumbers && (
                <div
                  className="flex items-start justify-center border-r pt-2 text-[11px] tabular-nums text-[var(--text-muted)]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-chrome)',
                  }}
                >
                  {getIsoWeekNumber(week[0])}
                </div>
              )}

              {week.map((ymd) => {
                const p = parseYmd(ymd);
                const inMonth = p.year === selectedParts.year && p.month === selectedParts.month;
                const isToday = ymd === todayYmd;
                const isSelected = ymd === selectedDate;
                const dayOccs = occurrencesByDay.get(ymd) ?? [];
                const visible = dayOccs.slice(0, 3);
                const hiddenCount = Math.max(0, dayOccs.length - 3);

                return (
                  <div
                    key={ymd}
                    onClick={() => setSelectedDate(ymd)}
                    onDoubleClick={() => openEventModal({ initialDate: ymd })}
                    className="group flex flex-col border-r last:border-r-0 p-1.5 overflow-hidden transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    }}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs tabular-nums"
                        style={{
                          backgroundColor: isToday ? 'var(--accent)' : 'transparent',
                          color: isToday
                            ? '#ffffff'
                            : inMonth
                              ? 'var(--text-primary)'
                              : 'var(--text-muted)',
                          fontWeight: isToday || isSelected ? 600 : 400,
                        }}
                      >
                        {p.day}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add event on ${ymd}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEventModal({ initialDate: ymd });
                        }}
                        className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="space-y-0.5 overflow-hidden">
                      {visible.map((occ) => {
                        const s = getZonedParts(occ.startAt, tz);
                        return (
                          <button
                            key={occ.occurrenceId}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOccurrence(occ);
                            }}
                            className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] font-medium truncate hover:brightness-95 cursor-pointer"
                            style={{
                              backgroundColor: occ.allDay ? occ.color : `${occ.color}18`,
                              color: occ.allDay ? '#ffffff' : 'var(--text-primary)',
                            }}
                          >
                            {!occ.allDay && (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: occ.color }}
                              />
                            )}
                            {!occ.allDay && (
                              <span className="shrink-0 tabular-nums text-[10px] opacity-75">
                                {formatTimeFromParts(s.hour, s.minute, preferences.timeFormat)}
                              </span>
                            )}
                            <span className="truncate">{occ.title}</span>
                          </button>
                        );
                      })}
                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(ymd);
                            setCalendarView('day');
                          }}
                          className="px-1.5 text-[10.5px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          +{hiddenCount} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (calendarView === 'agenda') {
    const activeDays = dayColumns.filter((d) => (occurrencesByDay.get(d)?.length ?? 0) > 0);
    return (
      <div className="h-full overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {activeDays.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon className="h-4 w-4" />}
              title="No upcoming events in the next 30 days"
              description="Try switching dates, enabling hidden calendars in the sidebar, or creating a new event."
              action={
                <button
                  type="button"
                  onClick={() => openEventModal({ initialDate: selectedDate })}
                  className="rounded-lg px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  Create Event
                </button>
              }
            />
          ) : (
            activeDays.map((dayYmd) => {
              const list = occurrencesByDay.get(dayYmd) ?? [];
              const isToday = dayYmd === todayYmd;
              return (
                <div
                  key={dayYmd}
                  className="rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div
                    className="flex items-center justify-between border-b px-4 py-2.5"
                    style={{
                      backgroundColor: 'var(--bg-chrome)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                        {formatWeekdayLong(weekdayFromYmd(dayYmd))}
                      </span>
                      <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                        {formatYmdByPreference(dayYmd, preferences.dateFormat)}
                      </span>
                      {isToday && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: 'var(--accent)' }}
                        >
                          Today
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEventModal({ initialDate: dayYmd })}
                      className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                  <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {list.map((occ) => {
                      const s = getZonedParts(occ.startAt, tz);
                      const e = getZonedParts(occ.endAt, tz);
                      return (
                        <button
                          key={occ.occurrenceId}
                          type="button"
                          onClick={() => setSelectedOccurrence(occ)}
                          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: occ.color }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                                  {occ.title}
                                </span>
                                {occ.isRecurring && (
                                  <Repeat className="h-3 w-3 text-[var(--text-muted)]" />
                                )}
                              </div>
                              {occ.location && (
                                <div className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                                  <MapPin className="h-3 w-3" />
                                  <span className="truncate">{occ.location}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs tabular-nums text-[var(--text-secondary)]">
                            {occ.allDay
                              ? 'All day'
                              : `${formatTimeFromParts(s.hour, s.minute, preferences.timeFormat)} – ${formatTimeFromParts(
                                  e.hour,
                                  e.minute,
                                  preferences.timeFormat,
                                )}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Day & Week Time Grid Views
  return (
    <div className="flex h-full flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Day Headers + All-Day Row */}
      <div
        className="grid shrink-0 border-b"
        style={{
          borderColor: 'var(--border-hairline)',
          gridTemplateColumns: `64px repeat(${dayColumns.length}, minmax(0, 1fr))`,
        }}
      >
        <div
          className="flex items-end justify-end border-r px-2 py-2 text-[10px] font-medium text-[var(--text-muted)]"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          All day
        </div>
        {dayColumns.map((ymd) => {
          const p = parseYmd(ymd);
          const isToday = ymd === todayYmd;
          const allDayOccs = (occurrencesByDay.get(ymd) ?? []).filter((o) => o.allDay);
          return (
            <div
              key={ymd}
              className="border-r last:border-r-0 px-2 py-2"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => setSelectedDate(ymd)}
                className="flex items-center gap-1.5 text-left cursor-pointer"
              >
                <span
                  className="text-[11px] font-semibold uppercase tracking-wide"
                  style={{ color: isToday ? 'var(--accent)' : 'var(--text-muted)' }}
                >
                  {formatWeekdayShort(weekdayFromYmd(ymd))}
                </span>
                <span
                  className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums"
                  style={{
                    backgroundColor: isToday ? 'var(--accent)' : 'transparent',
                    color: isToday ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  {p.day}
                </span>
              </button>
              {allDayOccs.length > 0 && (
                <div className="mt-1.5 space-y-1">
                  {allDayOccs.map((occ) => (
                    <button
                      key={occ.occurrenceId}
                      type="button"
                      onClick={() => setSelectedOccurrence(occ)}
                      className="block w-full truncate rounded px-2 py-0.5 text-left text-[11px] font-medium text-white cursor-pointer"
                      style={{ backgroundColor: occ.color }}
                    >
                      {occ.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Scrollable 24-Hour Time Grid */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        <div
          className="relative grid"
          style={{
            height: 24 * HOUR_HEIGHT,
            gridTemplateColumns: `64px repeat(${dayColumns.length}, minmax(0, 1fr))`,
          }}
        >
          {/* Time Labels Column */}
          <div className="relative border-r" style={{ borderColor: 'var(--border-hairline)' }}>
            {HOURS.map((h) => (
              <div
                key={h}
                className="relative text-right pr-2 text-[10.5px] tabular-nums text-[var(--text-muted)]"
                style={{ height: HOUR_HEIGHT }}
              >
                {h > 0 && (
                  <span className="relative -top-2">
                    {formatHourLabel(h, preferences.timeFormat)}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Day Columns */}
          {dayColumns.map((ymd) => {
            const isToday = ymd === todayYmd;
            const dayOccs = occurrencesByDay.get(ymd) ?? [];
            const positioned = layoutDayOccurrences(dayOccs, ymd, tz);

            return (
              <div
                key={ymd}
                className="relative border-r last:border-r-0"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {/* Hour Click Slots */}
                {HOURS.map((h) => (
                  <div
                    key={h}
                    onClick={() => handleSlotCreate(ymd, h)}
                    className="border-b transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{
                      height: HOUR_HEIGHT,
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                ))}

                {/* Current Time Indicator */}
                {isToday && (
                  <div
                    className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                    style={{ top: (currentMinutes / 60) * HOUR_HEIGHT }}
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-red-500" />
                    <div className="h-[1.5px] flex-1 bg-red-500" />
                  </div>
                )}

                {/* Positioned Overlapping Events */}
                {positioned.map((item) => {
                  const top = (item.startMinutes / 60) * HOUR_HEIGHT;
                  const height = Math.max(22, ((item.endMinutes - item.startMinutes) / 60) * HOUR_HEIGHT);
                  const widthPct = 100 / item.totalColumns;
                  const leftPct = item.column * widthPct;
                  const s = getZonedParts(item.occurrence.startAt, tz);

                  return (
                    <button
                      key={item.occurrence.occurrenceId}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOccurrence(item.occurrence);
                      }}
                      className="absolute z-10 overflow-hidden rounded-lg border px-2 py-1 text-left transition-shadow hover:shadow-md cursor-pointer"
                      style={{
                        top: top + 1,
                        height: height - 2,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        backgroundColor: `${item.occurrence.color}1E`,
                        borderColor: `${item.occurrence.color}55`,
                        borderLeftWidth: 3,
                        borderLeftColor: item.occurrence.color,
                      }}
                    >
                      <div className="flex items-center gap-1 truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                        <span className="truncate">{item.occurrence.title}</span>
                        {item.occurrence.isRecurring && (
                          <Repeat className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        )}
                      </div>
                      {height >= 36 && (
                        <div className="truncate text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                          {formatTimeFromParts(s.hour, s.minute, preferences.timeFormat)}
                          {item.occurrence.location ? ` · ${item.occurrence.location}` : ''}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
