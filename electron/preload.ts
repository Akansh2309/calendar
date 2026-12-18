import { contextBridge, ipcRenderer } from 'electron';
import type { AppCommandEvent, EkaBridgeApi } from '../shared/ekaApi';
import type { NotificationRecord } from '../shared/types';

const api: EkaBridgeApi = {
  bootstrap: () => ipcRenderer.invoke('eka:bootstrap'),

  createCalendar: (input) => ipcRenderer.invoke('eka:calendars:create', input),
  updateCalendar: (id, patch) => ipcRenderer.invoke('eka:calendars:update', id, patch),
  deleteCalendar: (id) => ipcRenderer.invoke('eka:calendars:delete', id),

  createEvent: (input) => ipcRenderer.invoke('eka:events:create', input),
  updateEvent: (id, input, scope, occurrenceKey) =>
    ipcRenderer.invoke('eka:events:update', id, input, scope, occurrenceKey),
  deleteEvent: (id, scope, occurrenceKey) =>
    ipcRenderer.invoke('eka:events:delete', id, scope, occurrenceKey),
  duplicateEvent: (id) => ipcRenderer.invoke('eka:events:duplicate', id),

  createTask: (input) => ipcRenderer.invoke('eka:tasks:create', input),
  updateTask: (id, patch) => ipcRenderer.invoke('eka:tasks:update', id, patch),
  deleteTask: (id) => ipcRenderer.invoke('eka:tasks:delete', id),

  createNote: (input) => ipcRenderer.invoke('eka:notes:create', input),
  updateNote: (id, patch) => ipcRenderer.invoke('eka:notes:update', id, patch),
  deleteNote: (id) => ipcRenderer.invoke('eka:notes:delete', id),

  search: (query) => ipcRenderer.invoke('eka:search', query),
  updatePreferences: (patch) => ipcRenderer.invoke('eka:preferences:update', patch),

  getNotifications: () => ipcRenderer.invoke('eka:notifications:list'),
  testNotification: () => ipcRenderer.invoke('eka:notifications:test'),
  markNotificationRead: (id) => ipcRenderer.invoke('eka:notifications:markRead', id),
  markAllNotificationsRead: () => ipcRenderer.invoke('eka:notifications:markAllRead'),
  dismissNotification: (id) => ipcRenderer.invoke('eka:notifications:dismiss', id),
  clearNotificationHistory: () => ipcRenderer.invoke('eka:notifications:clear'),

  pickAndPreviewIcs: () => ipcRenderer.invoke('eka:ics:pickPreview'),
  commitIcsImport: (params) => ipcRenderer.invoke('eka:ics:commit', params),
  exportIcsFile: (calendarIds) => ipcRenderer.invoke('eka:ics:export', calendarIds),
  exportBackupFile: () => ipcRenderer.invoke('eka:backup:export'),
  pickAndRestoreBackup: (mode) => ipcRenderer.invoke('eka:backup:restore', mode),
  revealDataFile: () => ipcRenderer.invoke('eka:data:reveal'),

  getMacOsCalendarStatus: () => ipcRenderer.invoke('eka:macos:status'),
  requestMacOsCalendarAccess: () => ipcRenderer.invoke('eka:macos:requestAccess'),
  listMacOsCalendars: () => ipcRenderer.invoke('eka:macos:listCalendars'),
  importFromMacOsCalendars: (params) => ipcRenderer.invoke('eka:macos:import', params),
  exportEventToMacOsCalendar: (params) => ipcRenderer.invoke('eka:macos:exportEvent', params),

  onNotificationCreated: (cb) => {
    const handler = (_ev: Electron.IpcRendererEvent, rec: NotificationRecord) => cb(rec);
    ipcRenderer.on('eka:event:notification', handler);
    return () => ipcRenderer.removeListener('eka:event:notification', handler);
  },
  onSystemAppearanceChanged: (cb) => {
    const handler = (_ev: Electron.IpcRendererEvent, dark: boolean) => cb(dark);
    ipcRenderer.on('eka:event:appearance', handler);
    return () => ipcRenderer.removeListener('eka:event:appearance', handler);
  },
  onAppCommand: (cb) => {
    const handler = (_ev: Electron.IpcRendererEvent, cmd: AppCommandEvent) => cb(cmd);
    ipcRenderer.on('eka:event:command', handler);
    return () => ipcRenderer.removeListener('eka:event:command', handler);
  },
};

contextBridge.exposeInMainWorld('eka', api);
