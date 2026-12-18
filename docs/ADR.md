# Eka Calendar — Architecture Decision Records (ADR)

## ADR-001: Desktop Shell — Electron vs. Tauri 2
- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Eka Calendar is a local-first macOS desktop productivity app using React, TypeScript, Vite, Tailwind CSS, Framer Motion, and Zustand. Local environment inspection showed Node.js v26.10.0, npm 11.19.1, and Swift 6.4 installed, while Rust/Cargo (`rustc`) and full Xcode.app are not installed.
- **Decision:** Use **Electron** as the desktop shell paired with a **compiled Swift helper (`eka-eventkit`)** for Apple EventKit access.
- **Consequences:**
  - Immediate compilation and execution without requiring a Rust toolchain.
  - Strict security posture enforced: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on renderer, typed IPC allowlist via `preload`, and no arbitrary remote content loading.
  - Native macOS Notifications (`Electron.Notification`), native app menus, global/local shortcuts, system appearance (`nativeTheme`), and `app.setLoginItemSettings` work natively.

## ADR-002: Local Persistence — SQLite as Single Source of Truth
- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Data must survive restarts, support relational links (events ↔ recurrence rules ↔ exceptions ↔ reminders ↔ tasks ↔ notes), migrations, transactions, and full backup/restore without cloud dependency.
- **Decision:** Use **SQLite** in the Electron main process (using Node's built-in `node:sqlite` or `better-sqlite3` — verified against the installed Electron Node runtime) stored in `app.getPath('userData')/eka-calendar.sqlite` with WAL mode and foreign keys enabled.
- **Consequences:**
  - All mutations pass through Zod/type validation in the main-process service layer before hitting SQLite.
  - Multi-step operations (e.g., series splits, restore from backup, ICS import) execute inside explicit SQLite transactions.
  - Renderer Zustand store acts strictly as a reactive cache/view-model hydrated from and committed to SQLite via IPC.

## ADR-003: Recurrence Model — Rule + Exception Architecture
- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Copying recurring events into hundreds of independent rows causes drift and breaks "this and following" / "entire series" edits.
- **Decision:** Store a single master event + `recurrence_rules` row + `event_exceptions` rows (`skip` or `override` keyed by `occurrence_key` ISO date/timestamp). Expand occurrences dynamically for the queried date range in a pure, timezone/DST-aware TypeScript recurrence engine shared by backend reminders and frontend calendar views.
- **Consequences:**
  - Editing "this occurrence" creates/updates an `event_exceptions` override row.
  - Editing "this and following" truncates the original rule's `until_date` before the split occurrence and inserts a new master series from that occurrence onward.
  - Editing "entire series" updates the master event and rule directly.

## ADR-004: macOS Calendar Integration (`EventKit`) — Safe Explicit Opt-In
- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** Silent two-way sync with Apple Calendar risks duplicating or overwriting personal events.
- **Decision:** Build a dedicated Swift 6.4 CLI helper (`native/macos/eka-eventkit.swift`) compiled to an arm64 binary using Apple's `EventKit` framework. Keep Eka's local SQLite calendars strictly separated from macOS External Calendars. Support explicit permission checks, safe read-only viewing/import with duplicate tracking (`external_uid` + `sync_state`), and explicit user-triggered export of selected Eka events—never silent overwrites or deletions.
- **Consequences:**
  - Clean separation between Eka local data and Apple Calendar data.
  - Works on macOS with explicit user permission; degrades gracefully on non-macOS or when permission is denied.

## ADR-005: Tactile Motion & Design System
- **Status:** Accepted
- **Date:** 2026-12-19
- **Context:** The application must feel calm, precise, native, and intentionally crafted rather than generic.
- **Decision:** Standardize a restraint-first token palette (warm paper/obsidian surfaces, crisp hairline borders, tabular numerals, `Inter`/system-UI stack) paired with three signature Framer Motion primitives:
  1. `SquashToggle` — knob elongates horizontally during spring travel, lands round.
  2. `GlideTabs` — leading edge of the active pill shoots ahead while the trailing edge catches up.
  3. `ProgressMorphButton` — action button morphs smoothly into a progress pill during async operations and morphs back with confirmation.
