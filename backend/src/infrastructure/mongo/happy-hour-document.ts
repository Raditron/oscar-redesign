import { eachWeekday, type Weekday } from '../../domain/shared/calendar-date.ts';
import type { PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { TimeOfDay } from '../../domain/shared/time-of-day.ts';
import { HappyHour } from '../../domain/happy-hour/happy-hour.ts';
import { HappyHourNote } from '../../domain/happy-hour/happy-hour-note.ts';
import { HappyHourWindow } from '../../domain/happy-hour/happy-hour-window.ts';
import { restoring } from './restoring.ts';

/** The one document in the `happyHour` collection: there is exactly one HappyHour, so one fixed id. */
export const HAPPY_HOUR_ID = 'happy-hour';

/** One night's window, HH:MM on the bar's wall clock; null on a night with none. */
type WindowDocument = { readonly from: string; readonly to: string } | null;

/** One discount override, for a category key or a drink id. A list rather than an object keyed by id, so no id is ever a field name. */
interface OverrideDocument {
  readonly id: string;
  readonly percent: number;
}

/**
 * How the HappyHour is kept in the `happyHour` collection: plain data that MongoDB can store. As with every document,
 * its shape is a storage decision and the HappyHour's is a domain one; this file is where the two meet.
 */
export interface HappyHourDocument {
  readonly _id: typeof HAPPY_HOUR_ID;
  readonly on: boolean;
  readonly week: Readonly<Record<Weekday, WindowDocument>>;
  readonly discountPercent: number;
  readonly note: PlainLocalizedText | null;
  readonly categories: readonly OverrideDocument[];
  readonly drinks: readonly OverrideDocument[];
}

export function toHappyHourDocument(happyHour: HappyHour): HappyHourDocument {
  return {
    _id: HAPPY_HOUR_ID,
    on: happyHour.on,
    week: eachWeekday((weekday) => windowDocument(happyHour.windowOn(weekday))),
    discountPercent: happyHour.discountPercent,
    note: happyHour.note?.toPlain() ?? null,
    categories: overrideDocuments(happyHour.categoryOverrides),
    drinks: overrideDocuments(happyHour.drinkOverrides),
  };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toHappyHour(document: HappyHourDocument): HappyHour {
  return restoring('happyHour', document._id, () =>
    HappyHour.of({
      on: document.on,
      week: eachWeekday((weekday) => toWindow(document.week[weekday])),
      discountPercent: document.discountPercent,
      note: document.note === null ? null : HappyHourNote.of(document.note),
      categories: overrides(document.categories),
      drinks: overrides(document.drinks),
    }),
  );
}

function windowDocument(window: HappyHourWindow | null): WindowDocument {
  return window === null ? null : { from: window.from.toString(), to: window.to.toString() };
}

function toWindow(document: WindowDocument): HappyHourWindow | null {
  return document === null ? null : HappyHourWindow.of({ from: TimeOfDay.parse(document.from), to: TimeOfDay.parse(document.to) });
}

const overrideDocuments = (overrides: ReadonlyMap<string, number>): OverrideDocument[] =>
  [...overrides].map(([id, percent]) => ({ id, percent }));

const overrides = (documents: readonly OverrideDocument[]): Map<string, number> =>
  new Map(documents.map(({ id, percent }) => [id, percent]));
