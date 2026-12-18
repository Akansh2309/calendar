# Eka Calendar

Eka Calendar is a desktop calendar, task manager, and notes app for macOS. Everything stays on your computer inside a local SQLite database. You do not need an account, an internet connection, or a cloud server to use it.

## Download and Run (macOS Apple Silicon)

If you just want to use the app without writing code or running terminal commands:

- **[Download Eka Calendar for Mac (.dmg)](https://github.com/Akansh2309/calendar/releases/latest/download/Eka-Calendar-0.1.0-arm64.dmg)**
- **[Download Eka Calendar App Archive (.zip)](https://github.com/Akansh2309/calendar/releases/latest/download/Eka-Calendar-0.1.0-arm64.zip)**
- Or browse all files on the [Releases page](https://github.com/Akansh2309/calendar/releases/latest).

### How to open it

1. Download the `.dmg` file above and double-click it.
2. Drag **Eka Calendar** into your **Applications** folder.
3. Because this release is not signed with an Apple Developer certificate yet, macOS Gatekeeper may show a warning the first time you open it. To allow it once, right-click (or Control-click) **Eka Calendar** in Applications, choose **Open**, and confirm **Open**. Alternatively, run `xattr -cr "/Applications/Eka Calendar.app"` in Terminal.

---

## What It Does

- **Dashboard**: Shows today's schedule, events coming up in the next week, tasks that are due or overdue, recent notes, and quick buttons to add new items.
- **Calendar Views**: Switch between Day, Week, Month, and Agenda views. Overlapping events sit cleanly side by side, and a line marks the current time.
- **Recurring Events**: Repeat events daily, weekly (pick specific weekdays), monthly, or yearly. When editing or deleting a repeating event, choose whether to change only that occurrence, that occurrence and future ones, or the whole series.
- **Reminders**: Get desktop notifications before events or tasks are due. If your Mac was off or the app was closed, missed reminders from the last 24 hours show up in the in-app bell menu when you open Eka again.
- **Tasks**: Organize work into Today, Upcoming, All Open, and Completed lists. Set priorities, due dates, times, reminders, and link tasks to calendar events.
- **Notes**: Write plain-text notes that save automatically as you type. You can pin important notes and link them to events or tasks.
- **Search**: Press `Cmd+K` anywhere in the app to search across events, tasks, and notes at the same time.
- **Import, Export, and Backups**: Import standard `.ics` calendar files with a preview screen that checks for duplicates first. Export `.ics` files or save a full JSON backup of your entire database and restore it later.
- **Apple Calendar Bridge**: Optionally connect to macOS Calendar (`EventKit`) to view and import your existing Apple calendars into separate read-only lists inside Eka, or export individual events back out.

---

## Keyboard Shortcuts

- `Cmd+K`: Open global search
- `Cmd+N`: New event
- `Cmd+Shift+T`: New task
- `Cmd+Shift+N`: New note
- `Cmd+T` or `T`: Jump to today
- `Cmd+1` to `Cmd+4`: Switch between Dashboard, Calendar, Tasks, and Notes
- `Cmd+,`: Open Settings
- `D`, `W`, `M`, `A`: Switch between Day, Week, Month, and Agenda views when viewing the calendar

---

## Where Your Data Lives

Eka stores everything in one SQLite file on your Mac:

`~/Library/Application Support/Eka Calendar/eka-calendar.sqlite`

You can click **Reveal DB in Finder** inside **Settings** to open this folder directly, or use **Export JSON Backup** to save a copy anywhere you like.

---

## Run From Source (For Developers)

You will need **Node.js 22 or newer**, **npm**, and **macOS Command Line Tools** (`swiftc`) if you want to build the native Apple Calendar helper.

```bash
git clone https://github.com/Akansh2309/calendar.git
cd calendar

# Install packages
npm install

# If Electron's binary download hits a local TLS certificate error on macOS:
NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem node node_modules/electron/install.js

# Compile the Swift EventKit helper for macOS
npm run build:macos-helper

# Start the app in development mode
npm run dev
```

### Useful Commands

```bash
# Type-check all TypeScript files
npm run typecheck

# Run automated tests (recurrence rules, ICS import/export, SQLite database)
npm test

# Build the production app (React renderer, Electron scripts, and Swift helper)
npm run build

# Launch the built desktop app
npm start

# Package macOS installers (.dmg and .zip) into the release/ folder
npm run package:release
```

---

## Project Layout

- `electron/`: Electron main process, preload bridge, SQLite database, migrations, notification scheduler, and macOS helper wrapper.
- `native/macos/`: Swift source (`eka-eventkit.swift`) for talking to Apple's EventKit framework.
- `shared/`: Shared TypeScript types, Zod validation schemas, date/timezone helpers, recurrence engine, and `.ics` parser/exporter.
- `src/`: React UI, Zustand store, views, dialogs, and custom Framer Motion controls.
- `tests/`: Automated Vitest tests.
- `docs/`: Architecture notes, changelog, and task board.

---

## Known Limitations

- **Notifications while closed**: Reminders fire as macOS desktop notifications while Eka is running. If the app is quit, reminders that passed in the last 24 hours are caught and listed as missed alerts the next time you open the app.
- **macOS Calendar permissions in dev mode**: When running from terminal with `npm run dev`, macOS ties Calendar permissions to your terminal app. For standalone permission prompts, use the packaged `.app` from the Releases page or `release/mac-arm64/Eka Calendar.app`.
