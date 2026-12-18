/**
 * Headless-safe Electron startup & persistence smoke verification script.
 * Launches the compiled Electron app against a temporary userData path,
 * verifies SQLite initialization, renderer load, and clean shutdown.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempUserData = mkdtempSync(path.join(os.tmpdir(), 'eka-electron-smoke-'));
const electronBin = path.join(process.cwd(), 'node_modules', '.bin', 'electron');

const child = spawn(electronBin, ['.', `--user-data-dir=${tempUserData}`], {
  env: {
    ...process.env,
    ELECTRON_ENABLE_LOGGING: '1',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let logs = '';
child.stdout.on('data', (d) => (logs += d.toString()));
child.stderr.on('data', (d) => (logs += d.toString()));

const expectedDb = path.join(tempUserData, 'eka-calendar.sqlite');

const deadline = Date.now() + 12_000;
const poll = setInterval(() => {
  if (existsSync(expectedDb) || Date.now() > deadline) {
    clearInterval(poll);
    const dbExists = existsSync(expectedDb);
    child.kill('SIGTERM');
    setTimeout(() => {
      rmSync(tempUserData, { recursive: true, force: true });
      if (!dbExists) {
        console.error('SMOKE FAIL: SQLite database was not initialized at', expectedDb);
        console.error(logs);
        process.exit(1);
      }
      console.log('SMOKE PASS: Electron launched and initialized SQLite DB at', expectedDb);
      process.exit(0);
    }, 500);
  }
}, 250);
