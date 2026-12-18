import { Notification } from 'electron';
import { EkaDatabase } from '../db/database';
import { expandEventsInRange } from '../../shared/recurrence';
import { parseYmd, ymdFromDateInTz, zonedPartsToUtcDate } from '../../shared/dates';
import type { NotificationRecord } from '../../shared/types';

export class NotificationScheduler {
  private timer: NodeJS.Timeout | null = null;
  private readonly db: EkaDatabase;
  private readonly onNewRecord: (record: NotificationRecord) => void;

  constructor(db: EkaDatabase, onNewRecord: (record: NotificationRecord) => void) {
    this.db = db;
    this.onNewRecord = onNewRecord;
  }

  public start(): void {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), 20_000);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public tick(nowInput = new Date()): NotificationRecord[] {
    const prefs = this.db.getPreferences();
    if (!prefs.notificationsEnabled) return [];

    const nowMs = nowInput.getTime();
    const lookbackMs = nowMs - 24 * 60 * 60 * 1000;
    const lookaheadMs = nowMs + 48 * 60 * 60 * 1000;
    const liveWindowMs = 90_000;

    const calendars = this.db.listCalendars();
    const events = this.db.listEvents();
    const tasks = this.db.listTasks();
    const created: NotificationRecord[] = [];

    const rangeStartIso = new Date(lookbackMs).toISOString();
    const rangeEndIso = new Date(lookaheadMs + 31 * 86_400_000).toISOString();
    const occurrences = expandEventsInRange(events, calendars, rangeStartIso, rangeEndIso, {
      includeHiddenCalendars: true,
    });

    for (const occ of occurrences) {
      const startMs = new Date(occ.startAt).getTime();
      for (const rem of occ.reminders) {
        if (!rem.enabled) continue;
        const triggerMs = startMs - rem.offsetMinutes * 60_000;
        if (triggerMs > nowMs || triggerMs < lookbackMs) continue;

        const fireAt = new Date(triggerMs).toISOString();
        const isLive = nowMs - triggerMs <= liveWindowMs;
        const body =
          rem.offsetMinutes === 0
            ? `Starting now${occ.location ? ` · ${occ.location}` : ''}`
            : `In ${formatOffsetLabel(rem.offsetMinutes)}${occ.location ? ` · ${occ.location}` : ''}`;

        const rec = this.db.recordNotificationDelivery({
          targetType: 'event',
          targetId: occ.eventId,
          occurrenceKey: occ.occurrenceKey,
          title: occ.title,
          body,
          fireAt,
          status: isLive ? 'delivered' : 'missed',
        });

        if (rec) {
          created.push(rec);
          if (isLive) {
            this.fireNativeNotification(rec.title, rec.body);
          }
          this.onNewRecord(rec);
        }
      }
    }

    for (const task of tasks) {
      if (task.status === 'completed' || !task.dueDate) continue;
      const { year, month, day } = parseYmd(task.dueDate);
      const [h, m] = (task.dueTime || '09:00').split(':').map(Number);
      const dueDateObj = zonedPartsToUtcDate(
        { year, month, day, hour: h || 9, minute: m || 0, second: 0 },
        prefs.timezone,
      );
      const dueMs = dueDateObj.getTime();
      const occKey = ymdFromDateInTz(dueDateObj, prefs.timezone);

      for (const rem of task.reminders) {
        if (!rem.enabled) continue;
        const triggerMs = dueMs - rem.offsetMinutes * 60_000;
        if (triggerMs > nowMs || triggerMs < lookbackMs) continue;

        const fireAt = new Date(triggerMs).toISOString();
        const isLive = nowMs - triggerMs <= liveWindowMs;
        const body =
          rem.offsetMinutes === 0
            ? `Task due now (${task.category})`
            : `Task due in ${formatOffsetLabel(rem.offsetMinutes)} (${task.category})`;

        const rec = this.db.recordNotificationDelivery({
          targetType: 'task',
          targetId: task.id,
          occurrenceKey: occKey,
          title: task.title,
          body,
          fireAt,
          status: isLive ? 'delivered' : 'missed',
        });

        if (rec) {
          created.push(rec);
          if (isLive) {
            this.fireNativeNotification(rec.title, rec.body);
          }
          this.onNewRecord(rec);
        }
      }
    }

    return created;
  }

  public fireNativeNotification(title: string, body: string): boolean {
    try {
      if (!Notification.isSupported()) return false;
      const notif = new Notification({
        title,
        body,
        silent: false,
      });
      notif.show();
      return true;
    } catch {
      return false;
    }
  }
}

export function formatOffsetLabel(minutes: number): string {
  if (minutes === 0) return '0 min';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440 && minutes % 60 === 0) {
    const h = minutes / 60;
    return h === 1 ? '1 hour' : `${h} hours`;
  }
  if (minutes % 1440 === 0) {
    const d = minutes / 1440;
    return d === 1 ? '1 day' : `${d} days`;
  }
  return `${minutes} min`;
}
