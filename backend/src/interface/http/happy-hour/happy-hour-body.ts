import { z } from 'zod';
import { HappyHourNote } from '../../../domain/happy-hour/happy-hour-note.ts';
import { HappyHourWindow } from '../../../domain/happy-hour/happy-hour-window.ts';
import type { HappyHourDetails } from '../../../domain/happy-hour/happy-hour.ts';
import { eachWeekday } from '../../../domain/shared/calendar-date.ts';
import type { LocalizedText } from '../../../domain/shared/localized-text.ts';
import { TimeOfDay } from '../../../domain/shared/time-of-day.ts';
import { localizedText, parsedText, viaDomain } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  on: 'Say whether the happy hour is on: true or false.',
  week: 'Enter the happy hour of each weekday, monday to sunday, or null for a night with none.',
  night: 'Enter the start and the end of the night\'s happy hour, or null when it has none.',
  from: 'Enter the time the happy hour starts as HH:MM, e.g. 18:00.',
  to: 'Enter the time the happy hour ends as HH:MM, e.g. 20:00, or 01:00 for one in the morning.',
  discountPercent: 'Enter the main discount as a whole percentage from 1 to 100.',
  categories: 'Enter the discounts of the categories as an object of whole percentages from 0 to 100, by category id.',
  drinks: 'Enter the discounts of the drinks as an object of whole percentages from 0 to 100, by drink id.',
  override: 'Enter a whole percentage from 0 (not in the happy hour) to 100, or leave the discount out.',
} as const;

// A night is null, or has both times; a window that doesn't start before it ends (by the night's reading) is refused by
// HappyHourWindow, and the refusal is on the night.
const night = z
  .object({ from: parsedText(MESSAGES.from, TimeOfDay.parse), to: parsedText(MESSAGES.to, TimeOfDay.parse) }, { error: MESSAGES.night })
  .nullable()
  .transform(viaDomain((times) => (times === null ? null : HappyHourWindow.of(times))));

const week = z.object(eachWeekday(() => night), { error: MESSAGES.week });

// The ranges are written here too, so a problem is on its own field; HappyHour checks them again.
const discountPercent = z
  .number({ error: MESSAGES.discountPercent })
  .int({ error: MESSAGES.discountPercent })
  .min(1, { error: MESSAGES.discountPercent })
  .max(100, { error: MESSAGES.discountPercent });

const override = z
  .number({ error: MESSAGES.override })
  .int({ error: MESSAGES.override })
  .min(0, { error: MESSAGES.override })
  .max(100, { error: MESSAGES.override });

/** A discount per key, its problems on `<field>.<key>`; a Map in the domain, which no key can ever spoil. */
const overrides = (message: string) =>
  z.record(z.string(), override, { error: message }).transform((byKey) => new Map(Object.entries(byKey)));

/** A note as the HappyHour holds one: at most 200 characters in each language (HappyHourNote). */
const happyHourNote = (text: LocalizedText | null): HappyHourNote | null => (text === null ? null : HappyHourNote.of(text));

/**
 * The body of PUT /admin/happy-hour (#65): the HappyHour as the admin panel sends it, all of it, since a save replaces it
 * whole: the switch, the week, the main percentage, the note, and the overrides of categories and of drinks.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`week.friday`,
 * `week.friday.from`, `discountPercent`, `categories.<id>`, `drinks.<id>`, `note.bg`), and a body that passes is turned
 * into domain values here, at the edge. A night's window and the note are made by the domain, so each rule and its
 * message are the domain's. Every weekday is there, null for a night with none, and the note is null or in both
 * languages, never a missing key. Ids that no longer exist are not refused: they are dropped by the service.
 */
export const HappyHourBody = z
  .object({
    on: z.boolean({ error: MESSAGES.on }),
    week,
    discountPercent,
    note: localizedText('note').nullable().transform(viaDomain(happyHourNote)),
    categories: overrides(MESSAGES.categories),
    drinks: overrides(MESSAGES.drinks),
  })
  .transform((details): HappyHourDetails => details);
