# Eka Calendar

A local-first calendar, task, and notes app for Mac. Everything lives in one SQLite file on your machine. No login, no cloud sync, no account required.

## Download

If you just want to run the app on an Apple Silicon Mac:

- [Download for Mac (.dmg)](https://github.com/Akansh2309/calendar/releases/latest/download/Eka-Calendar-0.1.0-arm64.dmg)
- [Download app archive (.zip)](https://github.com/Akansh2309/calendar/releases/latest/download/Eka-Calendar-0.1.0-arm64.zip)
- [All releases](https://github.com/Akansh2309/calendar/releases/latest)

Open the `.dmg`, drag **Eka Calendar** into **Applications**, and launch it.

Since I have not paid for an Apple Developer signing certificate, macOS Gatekeeper will complain the first time you open it. Right-click **Eka Calendar** in Applications, hit **Open**, and confirm **Open**. Or just run this in Terminal once:

```bash
xattr -cr "/Applications/Eka Calendar.app"
```

## What is in here

- **Dashboard**: Today's events, next 7 days, overdue/due tasks, quick-add buttons, and recent notes.
- **Calendar**: Day, Week, Month, and Agenda views with a current-time line and side-by-side layout when events overlap.
- **Repeating events**: Daily, weekly (pick specific days), monthly, and yearly rules. When you edit or delete a repeating event, you can apply it to just that instance, that instance forward, or the whole series.
- **Tasks**: Today, Upcoming, All Open, and Completed lists with priorities, due times, reminders, and links to calendar events.
- **Notes**: Plain-text notes that autosave as you type and can be pinned or linked to events and tasks.
- **Reminders**: Native Mac notifications while the app is running. If your Mac was asleep or the app was closed, missed reminders from the last 24 hours show up in the bell menu next time you open Eka.
- **Search**: Hit `Cmd+K` to search events, tasks, and notes together.
- **Import / Export / Backup**: Preview `.ics` files (with duplicate checks) before importing, export `.ics` files, or dump/restore your whole database as JSON.
- **Apple Calendar bridge**: Optional Swift helper using Apple's `EventKit`. You can grant access to pull in your Apple calendars as separate read-only lists, or push an event back out. Nothing gets overwritten silently.

## Shortcuts

- `Cmd+K`: Search everything
- `Cmd+N`: New event
- `Cmd+Shift+T`: New task
- `Cmd+Shift+N`: New note
- `Cmd+T` or `T`: Jump to today
- `Cmd+1` to `Cmd+4`: Switch between Dashboard, Calendar, Tasks, and Notes
- `Cmd+,`: Settings
- `D`, `W`, `M`, `A`: Switch between Day, Week, Month, and Agenda views

## Where your data is stored

`~/Library/Application Support/Eka Calendar/eka-calendar.sqlite`

There is a **Reveal DB in Finder** button in Settings if you ever want to grab the file yourself.

## Running from source

You need **Node.js 22+** and **macOS Command Line Tools** (`swiftc`) for the Apple Calendar helper.

```bash
git clone https://github.com/Akansh2309/calendar.git
cd calendar
npm install

# If Electron's installer hits a local TLS cert error on your Mac:
NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem node node_modules/electron/install.js

npm run build:macos-helper
npm run dev
```

Other scripts:

- `npm run typecheck`: Type-check everything
- `npm test`: Run Vitest tests (recurrence, ICS parsing, SQLite persistence)
- `npm run build`: Build renderer, Electron main/preload, and Swift helper
- `npm start`: Run the built app
- `npm run package:release`: Build `.dmg` and `.zip` into `release/`

## Caveats

- Notifications only fire natively while Eka is open. Anything missed while closed (up to 24 hours) is flagged inside the app on next launch.
- When running via `npm run dev` from Terminal, macOS attaches Calendar permissions to your Terminal app instead of Eka. Use the packaged `.app` if you want standalone permission prompts.
