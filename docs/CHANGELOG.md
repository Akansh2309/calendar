# Changelog

All notable changes to **Eka Calendar** are documented in this file.

## [0.1.0] - 2026-12-19
### Added
- **Architecture & Governance**: Initialized Git repository on `main`, `docs/ADR.md`, `docs/PROJECT_BOARD.md`, `docs/CHANGELOG.md`, and `README.md`.
- **Desktop Shell & Security**: Electron 45 shell with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, typed preload IPC bridge, native macOS menus/shortcuts, system appearance sync, and optional open-at-login setting.
- **Local SQLite Persistence**: `EkaDatabase` built on `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys, versioned migrations, transactions, full JSON backup & restore).
- **Design System & Tactile Motion**: Light/Dark theme tokens plus custom Framer Motion `SquashToggle`, `GlideTabs`, and `ProgressMorphButton` primitives.
- **Core Productivity Modules**:
  - Dashboard with Today's Agenda, Upcoming 7 days, Due/Overdue tasks, and quick-add controls.
  - Calendar views (Day, Week, Month, Agenda) with current-time indicator, all-day row, and non-overlapping column layout.
  - Event CRUD & Recurrence Engine supporting Daily/Weekly/Monthly/Yearly rules, month-boundary clamping, leap years, DST wall-clock preservation, exceptions (`skip`/`override`), and `this` / `this_and_following` / `entire_series` edits.
  - Reminders scheduler with deduplication, cancellation, missed-window recovery, and native macOS notifications.
  - Tasks (Today/Upcoming/All Open/Completed, priorities, event links, rescheduling) and autosaving linked Notes.
  - Global Search (`Cmd+K`), RFC 5545 ICS import preview/commit & export, and Settings.
  - Compiled Swift 6.4 `EventKit` helper (`native/macos/bin/eka-eventkit`) for opt-in Apple Calendar access.
- **QA & Packaging**: Verified with TypeScript (`tsc --noEmit`), Vitest (11/11 tests across recurrence, ICS, and SQLite persistence), live Electron Chromium smoke test, and macOS `.app` bundle build (`electron-builder`).
