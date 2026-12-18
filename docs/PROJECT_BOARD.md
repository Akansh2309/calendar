# Eka Calendar — AI Engineering Office Project Board

**Overall Progress:** `100%` — **All Milestones (1–11) Complete & Verified**

## Engineering Office Roster
- **PM / CTO:** Orchestrator — roadmap, dependency board, progress reporting
- **UI/UX Designer:** Design tokens, tactile motion primitives (`SquashToggle`, `GlideTabs`, `ProgressMorphButton`)
- **Frontend Engineer:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Zustand
- **Backend / Local Data Engineer:** SQLite (`node:sqlite`), versioned migrations, Zod validation, ICS, backup/restore
- **macOS Integration Engineer:** Native notifications, Swift 6.4 `EventKit` helper (`eka-eventkit`), menus, login item
- **QA & Testing Engineer:** Vitest suite (recurrence, DST, leap years, ICS, SQLite persistence) + live Electron smoke test
- **Security & Reliability Reviewer:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, localhost-only Vite, CSP
- **Release Engineer:** Dev/build/migrate/package scripts & macOS `.app` bundle

---

## Task Board

| Task ID | Description | Agent | Priority | Dependencies | Acceptance Criteria | Status | Testing Evidence |
|---|---|---|---|---|---|---|---|
| EKA-001 | Repo audit, ADR, Project Board, Changelog | PM / CTO | P0 | None | Workspace audited, ADRs & Board committed | DONE | Inspected workspace & toolchains |
| EKA-002 | Electron + Vite + React + TS + Tailwind + Vitest scaffold | Release / Backend | P0 | EKA-001 | App launches in Electron; renderer builds; Vitest runs | DONE | `npm run build` + `EKA_SMOKE_TEST=1` passed |
| EKA-003 | SQLite schema, migrations & typed repository layer | Backend | P0 | EKA-002 | All entities persisted across restart; migrations idempotent | DONE | `tests/database.test.ts` (4/4 passed) |
| EKA-004 | Design system, light/dark tokens & tactile motion primitives | UI/UX / Frontend | P0 | EKA-002 | SquashToggle, GlideTabs, ProgressMorphButton built & wired | DONE | Integrated across Sidebar, TopBar, Modals, Settings |
| EKA-005 | App shell, sidebar, Dashboard & quick-add | Frontend | P0 | EKA-003, EKA-004 | Live dashboard reflects SQLite data & quick-adds | DONE | Verified via `tsc`, `vite build`, live Electron boot |
| EKA-006 | Calendar views (Day, Week, Month, Agenda) & overlap engine | Frontend | P0 | EKA-003, EKA-004 | All 4 views navigate, scroll, show current time & overlaps | DONE | `tests/recurrence.test.ts` overlap test + build |
| EKA-007 | Event CRUD, validation & Recurrence engine + exceptions | Backend / Frontend | P0 | EKA-003, EKA-006 | Daily/Weekly/Monthly/Yearly + 3 edit scopes + DST/leap tested | DONE | `tests/recurrence.test.ts` (5/5) + `tests/database.test.ts` |
| EKA-008 | Reminders engine, missed-window recovery & native notifications | macOS / Backend | P1 | EKA-003, EKA-007 | Deduplication, cancel on edit/delete, alert history | DONE | `tests/database.test.ts` notification dedup test |
| EKA-009 | Tasks module (Today/Upcoming/Completed, priorities, event links) | Frontend / Backend | P1 | EKA-003, EKA-004 | Full CRUD, complete/reopen/reschedule, persisted | DONE | `tests/database.test.ts` + UI views |
| EKA-010 | Notes module (autosave, linked items, loss protection) | Frontend / Backend | P1 | EKA-003, EKA-004 | Autosave feedback, linked to events/tasks, persisted | DONE | `tests/database.test.ts` + `NotesView.tsx` |
| EKA-011 | Global Search (`Cmd+K`), ICS Import/Export, Backup/Restore, Settings | Backend / Frontend | P1 | EKA-007..010 | Instant search, ICS preview/dup check, full JSON backup/restore | DONE | `tests/ics.test.ts` (2/2) + `tests/database.test.ts` |
| EKA-012 | macOS EventKit Swift helper, native menus & login-item control | macOS Eng | P1 | EKA-003, EKA-011 | Helper compiles on macOS; explicit permissions; safe import/export | DONE | `eka-eventkit` compiled & `status` verified on macOS |
| EKA-013 | Full QA test suite, Security/IPC audit, UI polish & `.app` packaging | QA / Security / Release | P0 | EKA-005..012 | All tests green, security verified, `.app` packaged & runnable | DONE | `tsc` 0 errors, `vitest` 11/11, Electron smoke & `.app` build |
