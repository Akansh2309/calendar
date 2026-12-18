import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code');

export const calendarCreateSchema = z.object({
  name: z.string().trim().min(1, 'Calendar name is required').max(80),
  color: hexColorSchema,
  description: z.string().max(300).default(''),
  isVisible: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export const calendarUpdateSchema = calendarCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const recurrenceInputSchema = z
  .object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval: z.number().int().min(1).max(365).default(1),
    weekdays: z.array(z.number().int().min(0).max(6)).default([]),
    monthDay: z.number().int().min(1).max(31).nullable().default(null),
    endType: z.enum(['never', 'until', 'count']).default('never'),
    untilDate: z.string().nullable().default(null),
    count: z.number().int().min(1).max(999).nullable().default(null),
  })
  .superRefine((val, ctx) => {
    if (val.endType === 'until' && !val.untilDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'End date is required when recurrence ends on a date',
        path: ['untilDate'],
      });
    }
    if (val.endType === 'count' && (!val.count || val.count < 1)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Occurrence count must be at least 1',
        path: ['count'],
      });
    }
  });

export const reminderInputSchema = z.object({
  offsetMinutes: z.number().int().min(0).max(40320), // up to 4 weeks
  enabled: z.boolean().default(true),
});

export const eventInputSchema = z
  .object({
    calendarId: z.string().min(1, 'Calendar is required'),
    title: z.string().trim().min(1, 'Event title is required').max(200),
    description: z.string().max(5000).default(''),
    location: z.string().max(500).default(''),
    url: z
      .string()
      .max(1000)
      .default('')
      .refine((v) => v === '' || /^https?:\/\//i.test(v), 'URL must start with http:// or https://'),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    allDay: z.boolean().default(false),
    timezone: z.string().min(1).default('UTC'),
    color: hexColorSchema.nullable().default(null),
    status: z.enum(['confirmed', 'tentative', 'cancelled']).default('confirmed'),
    externalUid: z.string().nullable().default(null),
    recurrenceRule: recurrenceInputSchema.nullable().default(null),
    reminders: z.array(reminderInputSchema).default([]),
  })
  .superRefine((val, ctx) => {
    const startMs = Date.parse(val.startAt);
    const endMs = Date.parse(val.endAt);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      ctx.addIssue({ code: 'custom', message: 'Invalid start or end timestamp', path: ['startAt'] });
      return;
    }
    if (endMs < startMs) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time cannot be before start time',
        path: ['endAt'],
      });
    }
  });

export const eventUpdateSchema = z.object({
  id: z.string().min(1),
  scope: z.enum(['this', 'this_and_following', 'entire_series']).default('entire_series'),
  occurrenceKey: z.string().optional(),
  data: eventInputSchema,
});

export const eventDeleteSchema = z.object({
  id: z.string().min(1),
  scope: z.enum(['this', 'this_and_following', 'entire_series']).default('entire_series'),
  occurrenceKey: z.string().optional(),
});

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(240),
  description: z.string().max(4000).default(''),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().default(null),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  status: z.enum(['not_started', 'in_progress', 'completed']).default('not_started'),
  category: z.string().trim().max(60).default('Inbox'),
  linkedEventId: z.string().nullable().default(null),
  reminders: z.array(reminderInputSchema).default([]),
});

export const taskUpdateSchema = taskInputSchema.partial().extend({
  id: z.string().min(1),
});

export const noteInputSchema = z.object({
  title: z.string().max(200).default('Untitled note'),
  body: z.string().max(50000).default(''),
  pinned: z.boolean().default(false),
  linkedEventId: z.string().nullable().default(null),
  linkedTaskId: z.string().nullable().default(null),
});

export const noteUpdateSchema = noteInputSchema.partial().extend({
  id: z.string().min(1),
});

export const preferencesUpdateSchema = z.object({
  appearance: z.enum(['system', 'light', 'dark']).optional(),
  dateFormat: z.enum(['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  firstDayOfWeek: z.union([z.literal(0), z.literal(1), z.literal(6)]).optional(),
  timezone: z.string().min(1).optional(),
  defaultCalendarId: z.string().min(1).optional(),
  defaultEventDurationMinutes: z.number().int().min(5).max(720).optional(),
  defaultReminderMinutes: z.number().int().min(0).max(40320).nullable().optional(),
  notificationsEnabled: z.boolean().optional(),
  openAtLogin: z.boolean().optional(),
  macosCalendarSyncEnabled: z.boolean().optional(),
  showWeekNumbers: z.boolean().optional(),
});

export type CalendarCreateInput = z.infer<typeof calendarCreateSchema>;
export type CalendarUpdateInput = z.infer<typeof calendarUpdateSchema>;
export type EventInput = z.infer<typeof eventInputSchema>;
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>;
export type EventDeleteInput = z.infer<typeof eventDeleteSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
export type NoteInput = z.infer<typeof noteInputSchema>;
export type NoteUpdateInput = z.infer<typeof noteUpdateSchema>;
export type PreferencesUpdateInput = z.infer<typeof preferencesUpdateSchema>;
