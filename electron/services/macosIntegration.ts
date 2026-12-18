import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { app } from 'electron';
import type { MacOSCalendarSummary, MacOSEventSummary, PermissionStatus } from '../../shared/types';

const execFileAsync = promisify(execFile);

interface RawSwiftCalendar {
  id: string;
  title: string;
  color: string;
  allowsContentModifications: boolean;
  sourceTitle: string;
}

interface RawSwiftEvent {
  uid: string;
  calendarId: string;
  calendarTitle: string;
  title: string;
  notes: string;
  location: string;
  url: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
}

export class MacOsEventKitBridge {
  private getHelperPath(): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'macos-helper', 'eka-eventkit');
    }
    return path.join(app.getAppPath(), 'native', 'macos', 'bin', 'eka-eventkit');
  }

  public isAvailable(): boolean {
    return process.platform === 'darwin' && existsSync(this.getHelperPath());
  }

  private async runHelper<T>(args: string[], stdinJson?: unknown): Promise<T> {
    if (process.platform !== 'darwin') {
      throw new Error('macOS EventKit is only supported on macOS.');
    }
    const helperPath = this.getHelperPath();
    if (!existsSync(helperPath)) {
      throw new Error(
        'Native macOS EventKit helper is not built yet. Run "npm run build:macos-helper" to compile it.',
      );
    }

    if (stdinJson !== undefined) {
      const { spawn } = await import('node:child_process');
      return new Promise<T>((resolve, reject) => {
        const child = spawn(helperPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });
        let out = '';
        let errOut = '';
        child.stdout.on('data', (chunk) => (out += chunk.toString()));
        child.stderr.on('data', (chunk) => (errOut += chunk.toString()));
        child.on('close', (code) => {
          try {
            const parsed = JSON.parse(out.trim() || '{}');
            if (code !== 0 || parsed.error) {
              reject(new Error(parsed.error || errOut || `Helper exited with code ${code}`));
            } else {
              resolve(parsed as T);
            }
          } catch {
            reject(new Error(errOut || out || `Helper failed with code ${code}`));
          }
        });
        child.stdin.write(JSON.stringify(stdinJson));
        child.stdin.end();
      });
    }

    const { stdout } = await execFileAsync(helperPath, args, { timeout: 65_000 });
    const parsed = JSON.parse(stdout.trim() || '{}');
    if (parsed.error) throw new Error(String(parsed.error));
    return parsed as T;
  }

  public async getStatus(): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') return 'unavailable';
    if (!this.isAvailable()) return 'unavailable';
    const res = await this.runHelper<{ permissionStatus: PermissionStatus }>(['status']);
    return res.permissionStatus;
  }

  public async requestAccess(): Promise<PermissionStatus> {
    if (process.platform !== 'darwin') return 'unavailable';
    const res = await this.runHelper<{ permissionStatus: PermissionStatus }>(['request-access']);
    return res.permissionStatus;
  }

  public async listCalendars(): Promise<MacOSCalendarSummary[]> {
    const raw = await this.runHelper<RawSwiftCalendar[]>(['calendars']);
    return raw.map((c) => ({
      externalId: c.id,
      title: c.title,
      color: c.color,
      allowsContentModifications: c.allowsContentModifications,
      sourceTitle: c.sourceTitle,
    }));
  }

  public async fetchEvents(
    startIso: string,
    endIso: string,
    calendarIds: string[],
  ): Promise<MacOSEventSummary[]> {
    const args = ['events', startIso, endIso];
    if (calendarIds.length > 0) args.push(calendarIds.join(','));
    const raw = await this.runHelper<RawSwiftEvent[]>(args);
    return raw.map((e) => ({
      externalUid: e.uid,
      externalCalendarId: e.calendarId,
      calendarTitle: e.calendarTitle,
      title: e.title,
      notes: e.notes,
      location: e.location,
      url: e.url,
      startAt: e.startAt,
      endAt: e.endAt,
      allDay: e.allDay,
      hasRecurrence: false,
    }));
  }

  public async exportEvent(payload: {
    calendarId: string;
    title: string;
    notes: string;
    location: string;
    url: string;
    startAt: string;
    endAt: string;
    allDay: boolean;
    existingExternalUid?: string | null;
  }): Promise<{ externalId: string; uid: string }> {
    return this.runHelper<{ externalId: string; uid: string }>(['export-event'], payload);
  }
}
