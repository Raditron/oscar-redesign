import { eachWeekday, type Weekday } from '../../../domain/shared/calendar-date.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { HappyHourWindow } from '../../../domain/happy-hour/happy-hour-window.ts';
import type { HappyHour } from '../../../domain/happy-hour/happy-hour.ts';

// How the HappyHour looks on the wire (#65, H11), the same for guests and for the admin panel: the HTTP layer decides
// this, not the domain.

/** One night's window, HH:MM on Sofia's wall clock; an end before the start is after midnight. Null on a night with none. */
export type HappyHourWindowJson = { readonly from: string; readonly to: string } | null;

export interface HappyHourJson {
  readonly on: boolean;
  /** All seven weekdays: the night that starts on that day. */
  readonly week: Readonly<Record<Weekday, HappyHourWindowJson>>;
  /** The main percentage, 1 to 100. */
  readonly discountPercent: number;
  readonly note: PlainLocalizedText | null;
  /** Percentages from 0 (left out) to 100, by 'signature', 'classic' or a Category's id. */
  readonly categories: Readonly<Record<string, number>>;
  /** Percentages from 0 (left out) to 100, by a Cocktail's id or a MenuItem's id. */
  readonly drinks: Readonly<Record<string, number>>;
}

export function happyHourJson(happyHour: HappyHour): HappyHourJson {
  return {
    on: happyHour.on,
    week: eachWeekday((weekday) => windowJson(happyHour.windowOn(weekday))),
    discountPercent: happyHour.discountPercent,
    note: happyHour.note?.toPlain() ?? null,
    categories: Object.fromEntries(happyHour.categoryOverrides),
    drinks: Object.fromEntries(happyHour.drinkOverrides),
  };
}

function windowJson(window: HappyHourWindow | null): HappyHourWindowJson {
  return window === null ? null : { from: window.from.toString(), to: window.to.toString() };
}
