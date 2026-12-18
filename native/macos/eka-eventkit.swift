import Foundation
import EventKit
import AppKit

struct StatusOutput: Codable {
    let permissionStatus: String
}

struct CalendarOutput: Codable {
    let externalId: String
    let title: String
    let color: String
    let allowsContentModifications: Bool
    let sourceTitle: String
}

struct EventOutput: Codable {
    let externalUid: String
    let externalCalendarId: String
    let calendarTitle: String
    let title: String
    let notes: String
    let location: String
    let url: String
    let startAt: String
    let endAt: String
    let allDay: Bool
    let hasRecurrence: Bool
}

struct ExportInput: Codable {
    let calendarId: String
    let title: String
    let notes: String
    let location: String
    let url: String
    let startAt: String
    let endAt: String
    let allDay: Bool
    let existingExternalUid: String?
}

struct ExportOutput: Codable {
    let externalId: String
    let uid: String
}

struct ErrorOutput: Codable {
    let error: String
}

func mapAuthStatus(_ status: EKAuthorizationStatus) -> String {
    if #available(macOS 14.0, *) {
        switch status {
        case .fullAccess:
            return "authorized"
        case .writeOnly:
            return "restricted"
        case .denied:
            return "denied"
        case .restricted:
            return "restricted"
        case .notDetermined:
            return "not_determined"
        @unknown default:
            return "not_determined"
        }
    } else {
        switch status {
        case .authorized:
            return "authorized"
        case .fullAccess:
            return "authorized"
        case .writeOnly:
            return "restricted"
        case .denied:
            return "denied"
        case .restricted:
            return "restricted"
        case .notDetermined:
            return "not_determined"
        @unknown default:
            return "not_determined"
        }
    }
}

func colorToHex(_ cgColor: CGColor?) -> String {
    guard let cgColor = cgColor,
          let nsColor = NSColor(cgColor: cgColor)?.usingColorSpace(.sRGB) else {
        return "#4F46E5"
    }
    let r = Int(round(nsColor.redComponent * 255))
    let g = Int(round(nsColor.greenComponent * 255))
    let b = Int(round(nsColor.blueComponent * 255))
    return String(format: "#%02X%02X%02X", r, g, b)
}

func printJSON<T: Encodable>(_ value: T) {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.withoutEscapingSlashes]
    if let data = try? encoder.encode(value), let str = String(data: data, encoding: .utf8) {
        print(str)
    }
}

func isoFormatter() -> ISO8601DateFormatter {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
}

func parseIso(_ raw: String) -> Date? {
    if let d = isoFormatter().date(from: raw) {
        return d
    }
    let basic = ISO8601DateFormatter()
    basic.formatOptions = [.withInternetDateTime]
    return basic.date(from: raw)
}

let store = EKEventStore()
let args = CommandLine.arguments
let command = args.count > 1 ? args[1] : "status"

switch command {
case "status":
    let status = EKEventStore.authorizationStatus(for: .event)
    printJSON(StatusOutput(permissionStatus: mapAuthStatus(status)))

case "request-access":
    let semaphore = DispatchSemaphore(value: 0)
    var grantedResult = false
    if #available(macOS 14.0, *) {
        store.requestFullAccessToEvents { granted, _ in
            grantedResult = granted
            semaphore.signal()
        }
    } else {
        store.requestAccess(to: .event) { granted, _ in
            grantedResult = granted
            semaphore.signal()
        }
    }
    _ = semaphore.wait(timeout: .now() + 60)
    let status = EKEventStore.authorizationStatus(for: .event)
    let mapped = grantedResult ? "authorized" : mapAuthStatus(status)
    printJSON(StatusOutput(permissionStatus: mapped))

case "calendars":
    let status = EKEventStore.authorizationStatus(for: .event)
    let mapped = mapAuthStatus(status)
    guard mapped == "authorized" else {
        printJSON(ErrorOutput(error: "Calendar access not authorized (\(mapped))"))
        exit(1)
    }
    let cals = store.calendars(for: .event).map { cal in
        CalendarOutput(
            externalId: cal.calendarIdentifier,
            title: cal.title,
            color: colorToHex(cal.cgColor),
            allowsContentModifications: cal.allowsContentModifications,
            sourceTitle: cal.source.title
        )
    }
    printJSON(cals)

case "events":
    let status = EKEventStore.authorizationStatus(for: .event)
    let mapped = mapAuthStatus(status)
    guard mapped == "authorized" else {
        printJSON(ErrorOutput(error: "Calendar access not authorized (\(mapped))"))
        exit(1)
    }
    guard args.count >= 4, let startDate = parseIso(args[2]), let endDate = parseIso(args[3]) else {
        printJSON(ErrorOutput(error: "Usage: events <startIso> <endIso> [calendarIdsCommaSep]"))
        exit(1)
    }
    var selectedCals: [EKCalendar]? = nil
    if args.count >= 5 && !args[4].isEmpty {
        let ids = Set(args[4].split(separator: ",").map(String.init))
        selectedCals = store.calendars(for: .event).filter { ids.contains($0.calendarIdentifier) }
    }
    let predicate = store.predicateForEvents(withStart: startDate, end: endDate, calendars: selectedCals)
    let fmt = isoFormatter()
    let items = store.events(matching: predicate).map { ev in
        EventOutput(
            externalUid: ev.calendarItemExternalIdentifier ?? ev.eventIdentifier,
            externalCalendarId: ev.calendar.calendarIdentifier,
            calendarTitle: ev.calendar.title,
            title: ev.title ?? "Untitled",
            notes: ev.notes ?? "",
            location: ev.location ?? "",
            url: ev.url?.absoluteString ?? "",
            startAt: fmt.string(from: ev.startDate),
            endAt: fmt.string(from: ev.endDate),
            allDay: ev.isAllDay,
            hasRecurrence: ev.hasRecurrenceRules
        )
    }
    printJSON(items)

case "export-event":
    let status = EKEventStore.authorizationStatus(for: .event)
    let mapped = mapAuthStatus(status)
    guard mapped == "authorized" else {
        printJSON(ErrorOutput(error: "Calendar access not authorized (\(mapped))"))
        exit(1)
    }
    let inputData = FileHandle.standardInput.readDataToEndOfFile()
    guard let payload = try? JSONDecoder().decode(ExportInput.self, from: inputData),
          let startDate = parseIso(payload.startAt),
          let endDate = parseIso(payload.endAt) else {
        printJSON(ErrorOutput(error: "Invalid JSON export payload"))
        exit(1)
    }
    guard let targetCal = store.calendars(for: .event).first(where: { $0.calendarIdentifier == payload.calendarId }),
          targetCal.allowsContentModifications else {
        printJSON(ErrorOutput(error: "Target macOS calendar is missing or read-only"))
        exit(1)
    }
    let ekEvent = EKEvent(eventStore: store)
    ekEvent.calendar = targetCal
    ekEvent.title = payload.title
    ekEvent.notes = payload.notes.isEmpty ? nil : payload.notes
    ekEvent.location = payload.location.isEmpty ? nil : payload.location
    if !payload.url.isEmpty, let u = URL(string: payload.url) {
        ekEvent.url = u
    }
    ekEvent.startDate = startDate
    ekEvent.endDate = endDate
    ekEvent.isAllDay = payload.allDay
    do {
        try store.save(ekEvent, span: .thisEvent, commit: true)
        printJSON(ExportOutput(
            externalId: ekEvent.eventIdentifier ?? "",
            uid: ekEvent.calendarItemExternalIdentifier ?? ekEvent.eventIdentifier ?? ""
        ))
    } catch {
        printJSON(ErrorOutput(error: "Failed to save EventKit event: \(error.localizedDescription)"))
        exit(1)
    }

default:
    printJSON(ErrorOutput(error: "Unknown command: \(command)"))
    exit(1)
}
