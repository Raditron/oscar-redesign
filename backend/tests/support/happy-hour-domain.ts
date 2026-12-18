// A HappyHour built from plain data, for the domain tests: written out here rather than taken from the backend's
// starting list, so a test's expectations never come from the code it checks.
import { HappyHourNote } from '../../src/domain/happy-hour/happy-hour-note.ts';
import { HappyHourWindow } from '../../src/domain/happy-hour/happy-hour-window.ts';
import { HappyHour } from '../../src/domain/happy-hour/happy-hour.ts';
import type { Weekday } from '../../src/domain/shared/calendar-date.ts';
import { TimeOfDay } from '../../src/domain/shared/time-of-day.ts';

export const window = (from: string, to: string) => HappyHourWindow.of({ from: TimeOfDay.parse(from), to: TimeOfDay.parse(to) });

const NO_NIGHTS: Record<Weekday, HappyHourWindow | null> = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
};

export interface HappyHourSketch {
  readonly on?: boolean;
  readonly week?: Partial<Record<Weekday, HappyHourWindow | null>>;
  readonly discountPercent?: number;
  readonly note?: { readonly bg: string; readonly en: string } | null;
  readonly categories?: Readonly<Record<string, number>>;
  readonly drinks?: Readonly<Record<string, number>>;
}

/** A HappyHour that is on, with no night, 50 % and no overrides, but for what the sketch says. */
export function happyHourOf(sketch: HappyHourSketch = {}): HappyHour {
  return HappyHour.of({
    on: sketch.on ?? true,
    week: { ...NO_NIGHTS, ...sketch.week },
    discountPercent: sketch.discountPercent ?? 50,
    note: sketch.note === undefined || sketch.note === null ? null : HappyHourNote.of(sketch.note),
    categories: new Map(Object.entries(sketch.categories ?? {})),
    drinks: new Map(Object.entries(sketch.drinks ?? {})),
  });
}
