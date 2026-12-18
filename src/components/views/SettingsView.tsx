import React, { useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Database,
  Download,
  FolderOpen,
  Keyboard,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useEkaStore } from '@/store/useEkaStore';
import { GlideTabs, ProgressMorphButton, SquashToggle } from '@/components/motion/TactilePrimitives';
import { getEkaBridge } from '@/lib/bridge';
import type {
  AppearanceMode,
  DateFormatOption,
  MacOSCalendarSummary,
  TimeFormatOption,
} from '@shared/types';
import { addDaysToYmd, getCommonTimezones, parseYmd, ymdFromDateInTz, zonedPartsToUtcDate } from '@shared/dates';

export const SettingsView: React.FC = () => {
  const {
    preferences,
    calendars,
    integrations,
    dbPath,
    platform,
    appVersion,
    updatePreferences,
    replaceFromBootstrap,
    setEventsAndCalendars,
    setIcsModalOpen,
    pushToast,
  } = useEkaStore();

  const [macCals, setMacCals] = useState<MacOSCalendarSummary[]>([]);
  const [selectedMacIds, setSelectedMacIds] = useState<string[]>(
    integrations.macos_eventkit.selectedCalendarIds ?? [],
  );
  const [confirmReplaceRestore, setConfirmReplaceRestore] = useState(false);

  const localCals = calendars.filter((c) => c.source === 'local');

  const handleTestNotification = async () => {
    const res = await getEkaBridge().testNotification();
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Test notification sent via macOS' });
    } else {
      pushToast({
        tone: 'error',
        title: 'Notifications unavailable or denied',
        detail: 'Check System Settings → Notifications → Eka Calendar.',
      });
    }
  };

  const handleRequestMacAccess = async () => {
    const state = await getEkaBridge().requestMacOsCalendarAccess();
    useEkaStore.setState((s) => ({
      integrations: { ...s.integrations, macos_eventkit: state },
    }));
    if (state.permissionStatus === 'authorized') {
      const list = await getEkaBridge().listMacOsCalendars();
      setMacCals(list);
      if (selectedMacIds.length === 0) {
        setSelectedMacIds(list.map((c) => c.externalId));
      }
      pushToast({ tone: 'success', title: 'macOS Calendar access granted' });
    } else {
      pushToast({
        tone: 'info',
        title: `Calendar permission: ${state.permissionStatus}`,
        detail: 'You can update permissions in macOS System Settings → Privacy & Security → Calendars.',
      });
    }
  };

  const handleLoadMacCalendars = async () => {
    const list = await getEkaBridge().listMacOsCalendars();
    setMacCals(list);
    if (selectedMacIds.length === 0) {
      setSelectedMacIds(list.map((c) => c.externalId));
    }
  };

  const handleImportMacEvents = async () => {
    const tz = preferences.timezone;
    const today = ymdFromDateInTz(new Date(), tz);
    const startP = parseYmd(addDaysToYmd(today, -30));
    const endP = parseYmd(addDaysToYmd(today, 180));
    const startIso = zonedPartsToUtcDate({ ...startP, hour: 0, minute: 0, second: 0 }, tz).toISOString();
    const endIso = zonedPartsToUtcDate({ ...endP, hour: 23, minute: 59, second: 59 }, tz).toISOString();

    const res = await getEkaBridge().importFromMacOsCalendars({
      calendarIds: selectedMacIds,
      startIso,
      endIso,
    });
    setEventsAndCalendars(res.calendars, res.events, res.integration);
    pushToast({
      tone: 'success',
      title: 'macOS Calendar import complete',
      detail: `Imported ${res.imported} events (${res.skipped} already synced)`,
    });
  };

  const handleExportBackup = async () => {
    const res = await getEkaBridge().exportBackupFile();
    if (res) {
      pushToast({ tone: 'success', title: 'Full JSON backup saved', detail: res.filePath });
    }
  };

  const handleRestoreBackup = async (mode: 'merge' | 'replace') => {
    const res = await getEkaBridge().pickAndRestoreBackup(mode);
    if (res) {
      replaceFromBootstrap(res.payload);
      setConfirmReplaceRestore(false);
      pushToast({
        tone: 'success',
        title: `Restored ${res.restoredCount} records`,
        detail: mode === 'replace' ? 'Replaced workspace from backup.' : 'Merged into local database.',
      });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-6 pb-10">
        {/* Appearance & Formatting */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Appearance & Regional Formats
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[13px] font-medium text-[var(--text-primary)]">Theme</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Follows macOS light and dark appearance when set to System.
              </div>
            </div>
            <GlideTabs<AppearanceMode>
              size="sm"
              value={preferences.appearance}
              onChange={(appearance) => void updatePreferences({ appearance })}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Date Format
              </label>
              <select
                value={preferences.dateFormat}
                onChange={(e) =>
                  void updatePreferences({ dateFormat: e.target.value as DateFormatOption })
                }
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="MMM d, yyyy">Dec 19, 2026</option>
                <option value="dd/MM/yyyy">19/12/2026 (DD/MM/YYYY)</option>
                <option value="MM/dd/yyyy">12/19/2026 (MM/DD/YYYY)</option>
                <option value="yyyy-MM-dd">2026-12-19 (ISO)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Time Format
              </label>
              <GlideTabs<TimeFormatOption>
                size="sm"
                value={preferences.timeFormat}
                onChange={(timeFormat) => void updatePreferences({ timeFormat })}
                options={[
                  { value: '12h', label: '12-hour (1:30 PM)' },
                  { value: '24h', label: '24-hour (13:30)' },
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                First Day of Week
              </label>
              <select
                value={preferences.firstDayOfWeek}
                onChange={(e) =>
                  void updatePreferences({ firstDayOfWeek: Number(e.target.value) as 0 | 1 | 6 })
                }
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
                <option value={6}>Saturday</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Time Zone
              </label>
              <select
                value={preferences.timezone}
                onChange={(e) => void updatePreferences({ timezone: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                {getCommonTimezones().map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div>
              <div className="text-[13px] font-medium text-[var(--text-primary)]">Show Week Numbers</div>
              <div className="text-xs text-[var(--text-secondary)]">Display ISO week numbers in Month view</div>
            </div>
            <SquashToggle
              checked={preferences.showWeekNumbers}
              onChange={(showWeekNumbers) => void updatePreferences({ showWeekNumbers })}
              ariaLabel="Show week numbers"
            />
          </div>
        </section>

        {/* Calendar Defaults */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Scheduling Defaults
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Default Calendar
              </label>
              <select
                value={preferences.defaultCalendarId}
                onChange={(e) => void updatePreferences({ defaultCalendarId: e.target.value })}
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                {localCals.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Default Duration
              </label>
              <select
                value={preferences.defaultEventDurationMinutes}
                onChange={(e) =>
                  void updatePreferences({ defaultEventDurationMinutes: Number(e.target.value) })
                }
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={90}>90 minutes</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Default Reminder
              </label>
              <select
                value={preferences.defaultReminderMinutes === null ? '' : String(preferences.defaultReminderMinutes)}
                onChange={(e) =>
                  void updatePreferences({
                    defaultReminderMinutes: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border px-3 py-2 text-[13px] text-[var(--text-primary)]"
                style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="">None</option>
                <option value="0">At time of event</option>
                <option value="5">5 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>
            </div>
          </div>
        </section>

        {/* Notifications & macOS Behavior */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Reminders & macOS Notifications
              </h2>
            </div>
            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              Status: {integrations.macos_notifications.permissionStatus}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-medium text-[var(--text-primary)]">
                Enable Desktop Reminder Notifications
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Delivered via macOS Notification Center while Eka is running; missed reminders appear in Alert History on launch.
              </div>
            </div>
            <SquashToggle
              checked={preferences.notificationsEnabled}
              onChange={(notificationsEnabled) => void updatePreferences({ notificationsEnabled })}
              ariaLabel="Enable desktop notifications"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <div>
              <div className="text-[13px] font-medium text-[var(--text-primary)]">
                Open Eka at Login
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Launch automatically when signing into macOS (opt-in only).
              </div>
            </div>
            <SquashToggle
              checked={preferences.openAtLogin}
              onChange={(openAtLogin) => void updatePreferences({ openAtLogin })}
              ariaLabel="Open at login"
            />
          </div>

          <div className="flex items-center justify-end border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
            <ProgressMorphButton
              variant="secondary"
              label="Send Test Notification"
              loadingLabel="Sending…"
              successLabel="Sent"
              onClick={handleTestNotification}
            />
          </div>
        </section>

        {/* macOS Calendar (EventKit) Integration */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                macOS Calendar Integration (EventKit)
              </h2>
            </div>
            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              {integrations.macos_eventkit.permissionStatus}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Eka keeps your local calendars separate from Apple Calendar. With explicit permission, you can safely import macOS Calendar events into read-only external calendars (no silent overwrites) or export individual Eka events.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {integrations.macos_eventkit.permissionStatus !== 'authorized' ? (
              <ProgressMorphButton
                label="Grant macOS Calendar Access"
                loadingLabel="Requesting…"
                successLabel="Checked"
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                onClick={handleRequestMacAccess}
              />
            ) : (
              <>
                <ProgressMorphButton
                  variant="secondary"
                  label="Load Apple Calendars"
                  loadingLabel="Loading…"
                  successLabel="Loaded"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={handleLoadMacCalendars}
                />
                {macCals.length > 0 && (
                  <ProgressMorphButton
                    label="Import Selected (-30d to +180d)"
                    loadingLabel="Importing…"
                    successLabel="Imported"
                    onClick={handleImportMacEvents}
                  />
                )}
              </>
            )}
          </div>

          {macCals.length > 0 && (
            <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
              {macCals.map((mc) => {
                const checked = selectedMacIds.includes(mc.externalId);
                return (
                  <label
                    key={mc.externalId}
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-chrome)' }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedMacIds((prev) =>
                          checked
                            ? prev.filter((id) => id !== mc.externalId)
                            : [...prev, mc.externalId],
                        )
                      }
                    />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: mc.color }} />
                    <span className="truncate font-medium text-[var(--text-primary)]">{mc.title}</span>
                    <span className="ml-auto text-[10px] text-[var(--text-muted)]">{mc.sourceTitle}</span>
                  </label>
                );
              })}
            </div>
          )}

          {integrations.macos_eventkit.lastSyncAt && (
            <div className="text-[11px] text-[var(--text-muted)]">
              Last imported: {integrations.macos_eventkit.lastSyncAt}
            </div>
          )}
        </section>

        {/* Local Storage, Backup & ICS */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Local Database, Backup & Portability
            </h2>
          </div>

          <div
            className="flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
            style={{ backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                SQLite Database Location ({platform} · v{appVersion})
              </div>
              <div className="mt-0.5 truncate font-mono text-xs text-[var(--text-primary)]">
                {dbPath || 'Local userData directory'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void getEkaBridge().revealDataFile()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Reveal in Finder
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ProgressMorphButton
              variant="secondary"
              label="Export Full JSON Backup"
              loadingLabel="Exporting…"
              successLabel="Exported"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportBackup}
            />
            <ProgressMorphButton
              variant="secondary"
              label="Merge Backup JSON…"
              loadingLabel="Restoring…"
              successLabel="Merged"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => handleRestoreBackup('merge')}
            />
            {!confirmReplaceRestore ? (
              <button
                type="button"
                onClick={() => setConfirmReplaceRestore(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Replace Workspace from Backup…
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <ProgressMorphButton
                  variant="danger"
                  label="Confirm Replace All Data"
                  loadingLabel="Restoring…"
                  successLabel="Restored"
                  onClick={() => handleRestoreBackup('replace')}
                />
                <button
                  type="button"
                  onClick={() => setConfirmReplaceRestore(false)}
                  className="text-xs text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIcsModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              ICS Import / Export…
            </button>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section
          className="rounded-2xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Keyboard Shortcuts
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            {[
              ['⌘ K', 'Open Global Search'],
              ['⌘ N', 'New Event'],
              ['⌘ ⇧ T', 'New Task'],
              ['⌘ ⇧ N', 'New Note'],
              ['⌘ 1 / 2 / 3 / 4', 'Switch Dashboard / Calendar / Tasks / Notes'],
              ['⌘ ,', 'Open Settings'],
              ['⌘ T / T', 'Jump to Today'],
              ['D / W / M / A', 'Switch Day / Week / Month / Agenda views'],
            ].map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span className="text-[var(--text-secondary)]">{desc}</span>
                <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)]">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
