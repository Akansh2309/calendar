import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import os from 'node:os';
import { mkdirSync } from 'node:fs';

const defaultDir = path.join(os.homedir(), 'Library', 'Application Support', 'Eka Calendar');
const targetPath = process.argv[2] || path.join(defaultDir, 'eka-calendar.sqlite');

mkdirSync(path.dirname(targetPath), { recursive: true });
const db = new DatabaseSync(targetPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(`
  CREATE TABLE IF NOT EXISTS _migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
`);
const rows = db.prepare('SELECT version, name, applied_at FROM _migrations ORDER BY version ASC').all();
console.log(`Database path: ${targetPath}`);
console.log(`Applied migrations (${rows.length}):`, rows);
db.close();
