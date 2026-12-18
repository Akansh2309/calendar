import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  Notification,
  shell,
} from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { EkaDatabase } from './db/database';
import { NotificationScheduler } from './services/notificationScheduler';
import { MacOsEventKitBridge } from './services/macosIntegration';
import { buildIcsPreview, exportEventsToIcs, parseIcsCalendar } from '../shared/ics';
import type { AppCommandEvent } from '../shared/ekaApi';
import type { AppBootstrapData, BackupPayload } from '../shared/types';

let mainWindow: BrowserWindow | null = null;
let db: EkaDatabase;
let scheduler: NotificationScheduler;
const macosBridge = new MacOsEventKitBridge();

function sendCommand(cmd: AppCommandEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('eka:event:command', cmd);
  }
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Eka Calendar',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 18, y: 16 } : undefined,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0C0E12' : '#F5F5F3',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  return win;
}

function buildAppMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: 'Eka Calendar',
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              {
                label: 'Settings…',
                accelerator: 'Cmd+,',
                click: () => sendCommand({ type: 'open-settings' }),
              },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Event',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendCommand({ type: 'new-event' }),
        },
        {
          label: 'New Task',
          accelerator: 'CmdOrCtrl+Shift+T',
          click: () => sendCommand({ type: 'new-task' }),
        },
        {
          label: 'New Note',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendCommand({ type: 'new-note' }),
        },
        { type: 'separator' },
        {
          label: 'Search…',
          accelerator: 'CmdOrCtrl+K',
          click: () => sendCommand({ type: 'open-search' }),
        },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Dashboard',
          accelerator: 'CmdOrCtrl+1',
          click: () => sendCommand({ type: 'navigate', view: 'dashboard' }),
        },
        {
          label: 'Calendar',
          accelerator: 'CmdOrCtrl+2',
          click: () => sendCommand({ type: 'navigate', view: 'calendar' }),
        },
        {
          label: 'Tasks',
          accelerator: 'CmdOrCtrl+3',
          click: () => sendCommand({ type: 'navigate', view: 'tasks' }),
        },
        {
          label: 'Notes',
          accelerator: 'CmdOrCtrl+4',
          click: () => sendCommand({ type: 'navigate', view: 'notes' }),
        },
        { type: 'separator' },
        {
          label: 'Jump to Today',
          accelerator: 'CmdOrCtrl+T',
          click: () => sendCommand({ type: 'go-today' }),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }, ...(isMac ? [{ role: 'front' as const }] : [])],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function getBootstrapPayload(): AppBootstrapData {
  return {
    calendars: db.listCalendars(),
    events: db.listEvents(),
    tasks: db.listTasks(),
    notes: db.listNotes(),
    preferences: db.getPreferences(),
    notifications: db.listNotifications(),
    integrations: db.getIntegrations(),
    dbPath: db.dbPath,
    platform: process.platform,
    appVersion: app.getVersion(),
  };
}

function registerIpcHandlers(): void {
  ipcMain.handle('eka:bootstrap', async () => {
    const notifPerm = Notification.isSupported() ? 'authorized' : 'unavailable';
    db.updateIntegration('macos_notifications', { permissionStatus: notifPerm });
    try {
      const ekStatus = await macosBridge.getStatus();
      db.updateIntegration('macos_eventkit', { permissionStatus: ekStatus });
    } catch {
      // Keep DB state if helper missing
    }
    return getBootstrapPayload();
  });

  ipcMain.handle('eka:calendars:create', (_e, input) => db.createCalendar(input));
  ipcMain.handle('eka:calendars:update', (_e, id, patch) => db.updateCalendar(id, patch));
  ipcMain.handle('eka:calendars:delete', (_e, id) => db.deleteCalendar(id));

  ipcMain.handle('eka:events:create', (_e, input) => {
    const created = db.createEvent(input);
    scheduler.tick();
    return created;
  });
  ipcMain.handle('eka:events:update', (_e, id, input, scope, occurrenceKey) => {
    db.updateEvent(id, input, scope, occurrenceKey);
    scheduler.tick();
    return db.listEvents();
  });
  ipcMain.handle('eka:events:delete', (_e, id, scope, occurrenceKey) => {
    db.deleteEvent(id, scope, occurrenceKey);
    return db.listEvents();
  });
  ipcMain.handle('eka:events:duplicate', (_e, id) => {
    const dup = db.duplicateEvent(id);
    scheduler.tick();
    return dup;
  });

  ipcMain.handle('eka:tasks:create', (_e, input) => {
    const created = db.createTask(input);
    scheduler.tick();
    return created;
  });
  ipcMain.handle('eka:tasks:update', (_e, id, patch) => {
    const updated = db.updateTask(id, patch);
    scheduler.tick();
    return updated;
  });
  ipcMain.handle('eka:tasks:delete', (_e, id) => db.deleteTask(id));

  ipcMain.handle('eka:notes:create', (_e, input) => db.createNote(input));
  ipcMain.handle('eka:notes:update', (_e, id, patch) => db.updateNote(id, patch));
  ipcMain.handle('eka:notes:delete', (_e, id) => db.deleteNote(id));

  ipcMain.handle('eka:search', (_e, query: string) => db.searchAll(query));

  ipcMain.handle('eka:preferences:update', (_e, patch) => {
    const next = db.updatePreferences(patch);
    nativeTheme.themeSource = next.appearance;
    if (patch.openAtLogin !== undefined && (process.platform === 'darwin' || process.platform === 'win32')) {
      try {
        app.setLoginItemSettings({ openAtLogin: next.openAtLogin });
      } catch {
        // Ignore in dev shell if OS restricts login item
      }
    }
    return next;
  });

  ipcMain.handle('eka:notifications:list', () => db.listNotifications());
  ipcMain.handle('eka:notifications:test', () => {
    const supported = Notification.isSupported();
    if (!supported) {
      db.updateIntegration('macos_notifications', { permissionStatus: 'unavailable' });
      return { ok: false, status: 'unavailable' as const };
    }
    const ok = scheduler.fireNativeNotification(
      'Eka Calendar Notification Test',
      'Native desktop reminders are working on your Mac.',
    );
    const status = ok ? ('authorized' as const) : ('denied' as const);
    db.updateIntegration('macos_notifications', { permissionStatus: status });
    return { ok, status };
  });
  ipcMain.handle('eka:notifications:markRead', (_e, id) => db.markNotificationRead(id));
  ipcMain.handle('eka:notifications:markAllRead', () => db.markAllNotificationsRead());
  ipcMain.handle('eka:notifications:dismiss', (_e, id) => db.dismissNotification(id));
  ipcMain.handle('eka:notifications:clear', () => db.clearNotificationHistory());

  ipcMain.handle('eka:ics:pickPreview', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import ICS Calendar File',
      filters: [{ name: 'iCalendar Files', extensions: ['ics'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const rawContent = await readFile(filePath, 'utf-8');
    const prefs = db.getPreferences();
    const parsed = parseIcsCalendar(rawContent, prefs.timezone);
    const preview = buildIcsPreview(parsed, db.listEvents());
    return {
      fileName: path.basename(filePath),
      rawContent,
      preview,
    };
  });

  ipcMain.handle(
    'eka:ics:commit',
    (
      _e,
      params: {
        rawContent: string;
        targetCalendarId: string;
        duplicatePolicy: 'skip' | 'overwrite' | 'duplicate';
      },
    ) => {
      const prefs = db.getPreferences();
      const parsed = parseIcsCalendar(params.rawContent, prefs.timezone);
      const preview = buildIcsPreview(parsed, db.listEvents());
      let imported = 0;
      let updated = 0;
      let skipped = 0;

      db.transaction(() => {
        for (let i = 0; i < parsed.length; i += 1) {
          const item = parsed[i];
          const prev = preview[i];
          if (item.validationError) {
            skipped++;
            continue;
          }
          const payload = {
            calendarId: params.targetCalendarId,
            title: item.title,
            description: item.description,
            location: item.location,
            url: item.url,
            startAt: item.startAt,
            endAt: item.endAt,
            timezone: item.timezone || prefs.timezone,
            allDay: item.allDay,
            color: null,
            status: 'confirmed' as const,
            recurrenceRule: item.recurrenceRule,
            reminders:
              prefs.defaultReminderMinutes !== null
                ? [{ offsetMinutes: prefs.defaultReminderMinutes, enabled: true }]
                : [],
            externalUid: item.uid,
          };

          if (prev.isDuplicate && prev.existingEventId) {
            if (params.duplicatePolicy === 'skip') {
              skipped++;
              continue;
            }
            if (params.duplicatePolicy === 'overwrite') {
              db.updateEvent(prev.existingEventId, payload, 'entire_series');
              updated++;
              continue;
            }
          }

          db.createEvent({
            ...payload,
            externalUid: params.duplicatePolicy === 'duplicate' && prev.isDuplicate ? null : item.uid,
          });
          imported++;
        }
      });

      scheduler.tick();
      return { imported, updated, skipped, events: db.listEvents() };
    },
  );

  ipcMain.handle('eka:ics:export', async (_e, calendarIds?: string[]) => {
    const allEvents = db.listEvents();
    const filtered =
      calendarIds && calendarIds.length > 0
        ? allEvents.filter((ev) => calendarIds.includes(ev.calendarId))
        : allEvents;
    const res = await dialog.showSaveDialog({
      title: 'Export Events as ICS',
      defaultPath: `eka-calendar-${new Date().toISOString().slice(0, 10)}.ics`,
      filters: [{ name: 'iCalendar', extensions: ['ics'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const ics = exportEventsToIcs(filtered, 'Eka Calendar');
    await writeFile(res.filePath, ics, 'utf-8');
    return { filePath: res.filePath, count: filtered.length };
  });

  ipcMain.handle('eka:backup:export', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Export Eka Full Backup',
      defaultPath: `eka-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'Eka Backup JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const bundle = db.exportBackupBundle();
    await writeFile(res.filePath, JSON.stringify(bundle, null, 2), 'utf-8');
    return { filePath: res.filePath };
  });

  ipcMain.handle('eka:backup:restore', async (_e, mode: 'merge' | 'replace') => {
    const res = await dialog.showOpenDialog({
      title: 'Restore Eka Backup',
      filters: [{ name: 'Eka Backup JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const raw = await readFile(res.filePaths[0], 'utf-8');
    const bundle = JSON.parse(raw) as BackupPayload;
    const { restoredCount } = db.restoreBackupBundle(bundle, mode);
    const prefs = db.getPreferences();
    nativeTheme.themeSource = prefs.appearance;
    return { restoredCount, payload: getBootstrapPayload() };
  });

  ipcMain.handle('eka:data:reveal', () => {
    shell.showItemInFolder(db.dbPath);
  });

  ipcMain.handle('eka:macos:status', async () => {
    try {
      const status = await macosBridge.getStatus();
      return db.updateIntegration('macos_eventkit', { permissionStatus: status, lastError: null });
    } catch (err) {
      return db.updateIntegration('macos_eventkit', {
        permissionStatus: 'unavailable',
        lastError: err instanceof Error ? err.message : 'Unavailable',
      });
    }
  });

  ipcMain.handle('eka:macos:requestAccess', async () => {
    try {
      const status = await macosBridge.requestAccess();
      return db.updateIntegration('macos_eventkit', { permissionStatus: status, lastError: null });
    } catch (err) {
      return db.updateIntegration('macos_eventkit', {
        lastError: err instanceof Error ? err.message : 'Failed to request calendar access',
      });
    }
  });

  ipcMain.handle('eka:macos:listCalendars', async () => macosBridge.listCalendars());

  ipcMain.handle(
    'eka:macos:import',
    async (_e, params: { calendarIds: string[]; startIso: string; endIso: string }) => {
      try {
        const macCals = await macosBridge.listCalendars();
        const macEvents = await macosBridge.fetchEvents(
          params.startIso,
          params.endIso,
          params.calendarIds,
        );
        const prefs = db.getPreferences();
        let imported = 0;
        let skipped = 0;

        db.transaction(() => {
          const existingCals = db.listCalendars();
          const calByExtId = new Map(
            existingCals.filter((c) => c.externalId).map((c) => [c.externalId!, c]),
          );
          const existingEvents = db.listEvents();
          const seenUids = new Set(
            existingEvents.filter((e) => e.externalUid).map((e) => e.externalUid!),
          );

          for (const mc of macCals) {
            if (params.calendarIds.length > 0 && !params.calendarIds.includes(mc.externalId)) continue;
            if (!calByExtId.has(mc.externalId)) {
              const created = db.createCalendar(
                {
                  name: `${mc.title} (macOS)`,
                  color: mc.color,
                  description: `Imported from macOS Calendar (${mc.sourceTitle})`,
                  isDefault: false,
                  isVisible: true,
                },
                { source: 'macos', externalId: mc.externalId, readOnly: true },
              );
              calByExtId.set(mc.externalId, created);
            }
          }

          for (const ev of macEvents) {
            if (seenUids.has(ev.externalUid)) {
              skipped++;
              continue;
            }
            const targetCal = calByExtId.get(ev.externalCalendarId);
            if (!targetCal) continue;
            db.createEvent({
              calendarId: targetCal.id,
              title: ev.title,
              description: ev.notes,
              location: ev.location,
              url: ev.url,
              startAt: ev.startAt,
              endAt: ev.endAt,
              timezone: prefs.timezone,
              allDay: ev.allDay,
              color: null,
              status: 'confirmed',
              recurrenceRule: null,
              reminders: [],
              externalUid: ev.externalUid,
            });
            seenUids.add(ev.externalUid);
            imported++;
          }
        });

        const integration = db.updateIntegration('macos_eventkit', {
          permissionStatus: 'authorized',
          lastSyncAt: new Date().toISOString(),
          lastError: null,
          selectedCalendarIds: params.calendarIds,
        });

        return {
          imported,
          skipped,
          calendars: db.listCalendars(),
          events: db.listEvents(),
          integration,
        };
      } catch (err) {
        db.updateIntegration('macos_eventkit', {
          lastError: err instanceof Error ? err.message : 'macOS Calendar import failed',
        });
        throw err;
      }
    },
  );

  ipcMain.handle(
    'eka:macos:exportEvent',
    async (_e, params: { eventId: string; targetMacCalendarId: string }) => {
      const ev = db.getEventById(params.eventId);
      if (!ev) throw new Error('Event not found');
      return macosBridge.exportEvent({
        calendarId: params.targetMacCalendarId,
        title: ev.title,
        notes: ev.description,
        location: ev.location,
        url: ev.url,
        startAt: ev.startAt,
        endAt: ev.endAt,
        allDay: ev.allDay,
        existingExternalUid: ev.externalUid,
      });
    },
  );
}

app.setName('Eka Calendar');

if (process.env.EKA_USER_DATA_DIR) {
  app.setPath('userData', process.env.EKA_USER_DATA_DIR);
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'eka-calendar.sqlite');
  db = new EkaDatabase(dbPath);

  const prefs = db.getPreferences();
  nativeTheme.themeSource = prefs.appearance;

  scheduler = new NotificationScheduler(db, (rec) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('eka:event:notification', rec);
    }
  });

  registerIpcHandlers();
  buildAppMenu();
  mainWindow = createWindow();
  scheduler.start();

  if (process.env.EKA_SMOKE_TEST === '1') {
    const errors: string[] = [];
    mainWindow.webContents.on('console-message', (ev) => {
      if (ev.level === 'error') errors.push(`console(${ev.level}): ${ev.message}`);
    });
    mainWindow.webContents.on('render-process-gone', (_e, details) => {
      errors.push(`render-process-gone: ${details.reason}`);
    });
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 800));
        const probe = await mainWindow!.webContents.executeJavaScript(`
          (async () => {
            const hasBridge = Boolean(window.eka);
            const boot = await window.eka.bootstrap();
            const heading = document.body.innerText.slice(0, 200);
            return { hasBridge, calendars: boot.calendars.length, heading };
          })()
        `);
        console.log('EKA_SMOKE_RESULT:', JSON.stringify({ ...probe, errors }));
        if (!probe.hasBridge || probe.calendars < 3 || errors.length > 0) {
          process.exitCode = 1;
        }
      } catch (err) {
        console.error('EKA_SMOKE_ERROR:', err);
        process.exitCode = 1;
      } finally {
        app.quit();
      }
    });
  }

  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('eka:event:appearance', nativeTheme.shouldUseDarkColors);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  scheduler?.stop();
  db?.close();
});
