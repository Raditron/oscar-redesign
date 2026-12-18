import { eachWeekday, WEEKDAYS, type Weekday } from '../shared/calendar-date.ts';
import { DomainError } from '../shared/domain-error.ts';
import type { HappyHourNote } from './happy-hour-note.ts';
import type { HappyHourWindow } from './happy-hour-window.ts';
import type { OneWindowHappyHour } from './one-window-happy-hour.ts';

/** A main discount that isn't a whole percentage from 1 to 100. */
export class InvalidDiscountPercentError extends DomainError {
  override readonly name = 'InvalidDiscountPercentError';

  constructor(percent: number) {
    super(`The happy hour's main discount is a whole percentage from 1 to 100, not ${percent}.`);
  }
}

/** A Discount override that isn't a whole percentage from 0 to 100. */
export class InvalidDiscountOverrideError extends DomainError {
  override readonly name = 'InvalidDiscountOverrideError';
  /** The category key or the drink id it was given for. */
  readonly key: string;

  constructor({ key, percent }: { readonly key: string; readonly percent: number }) {
    super(`A discount for a category or a drink is a whole percentage from 0 (left out) to 100, not ${percent} for ${key}.`);
    this.key = key;
  }
}

/** The two groups of cocktails that are not a Category, named in a category override by these keys. */
export const COCKTAIL_GROUP_KEYS = ['signature', 'classic'] as const;

/** What an Admin says about the HappyHour: all of it, since it is replaced whole. */
export interface HappyHourDetails {
  /** The one switch for the whole happy hour. */
  readonly on: boolean;
  /** Each night's window, written on the weekday of its evening; null when that night has none. */
  readonly week: Readonly<Record<Weekday, HappyHourWindow | null>>;
  /** The main discount, for everything no override speaks of: 40 for 40 % off. */
  readonly discountPercent: number;
  readonly note: HappyHourNote | null;
  /**
   * Discount overrides by category key: 'signature', 'classic' or a Category's id, each from 0 to 100. 0 leaves the
   * category out of the happy hour.
   */
  readonly categories: ReadonlyMap<string, number>;
  /** Discount overrides by drink: a Cocktail's id or a MenuItem's id, each from 0 to 100. 0 leaves the drink out. */
  readonly drinks: ReadonlyMap<string, number>;
}

/** Which overrides are still of something that exists: the keys and ids the bar's menu has now. */
export interface KnownKeys {
  /** 'signature', 'classic' and every Category's id. */
  readonly categoryKeys: ReadonlySet<string>;
  /** Every Cocktail's id and every MenuItem's id. */
  readonly drinkIds: ReadonlySet<string>;
}

/**
 * When and how much the bar discounts its drinks (#65): an on/off switch, a HappyHourWindow for each weekday's night, a
 * main percentage, a short note in both languages, and Discount overrides, each from 0 to 100, for a category and for a
 * single drink. There is exactly one.
 *
 * An aggregate, and a singleton, like the VenueSettings: it needs no id, and an Admin's save replaces it whole, so it
 * is built and checked like a value object, with no method that changes it. It is kept apart from the VenueSettings: the
 * hours of the bar and the happy hour change for different reasons, and a window need not sit inside the hours.
 *
 * The rule of the percentage lives here (percentFor): a drink's own override, else its category's, else the main
 * percentage. 0 is an override, and means the drink is left out. Whether the happy hour is on, and which night's
 * window it is now, are not part of that rule: the site reads them from `on` and the week, with the clock it has.
 */
export class HappyHour {
  private readonly _on: boolean;
  private readonly _week: Readonly<Record<Weekday, HappyHourWindow | null>>;
  private readonly _discountPercent: number;
  private readonly _note: HappyHourNote | null;
  private readonly _categories: ReadonlyMap<string, number>;
  private readonly _drinks: ReadonlyMap<string, number>;

  private constructor(details: HappyHourDetails) {
    this._on = details.on;
    // Copies: the caller's objects could still be changed after they were handed in.
    this._week = { ...details.week };
    this._discountPercent = details.discountPercent;
    this._note = details.note;
    this._categories = new Map(details.categories);
    this._drinks = new Map(details.drinks);
  }

  /**
   * Refuses with InvalidDiscountPercentError a main discount that isn't a whole number from 1 to 100, and with
   * InvalidDiscountOverrideError an override that isn't a whole number from 0 to 100.
   */
  static of(details: HappyHourDetails): HappyHour {
    const percent = details.discountPercent;
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) throw new InvalidDiscountPercentError(percent);
    for (const overrides of [details.categories, details.drinks]) {
      for (const [key, override] of overrides) {
        if (!Number.isInteger(override) || override < 0 || override > 100) {
          throw new InvalidDiscountOverrideError({ key, percent: override });
        }
      }
    }
    return new HappyHour(details);
  }

  /**
   * The starting happy hour (#65, H12): on, the one window of the old happy hour on every weekday, its percentage, no
   * note and no overrides. So a bar that had one window every night reads as it did before.
   */
  static startingFrom(old: OneWindowHappyHour): HappyHour {
    return new HappyHour({
      on: true,
      week: eachWeekday(() => old.window),
      discountPercent: old.discountPercent,
      note: null,
      categories: new Map(),
      drinks: new Map(),
    });
  }

  get on(): boolean {
    return this._on;
  }

  /** The window of the night that starts on `weekday`, or null when that night has none. */
  windowOn(weekday: Weekday): HappyHourWindow | null {
    return this._week[weekday];
  }

  get discountPercent(): number {
    return this._discountPercent;
  }

  get note(): HappyHourNote | null {
    return this._note;
  }

  /** The category overrides, by 'signature', 'classic' or a Category's id. */
  get categoryOverrides(): ReadonlyMap<string, number> {
    return this._categories;
  }

  /** The drink overrides, by a Cocktail's id or a MenuItem's id. */
  get drinkOverrides(): ReadonlyMap<string, number> {
    return this._drinks;
  }

  /**
   * The percentage off for a drink: its own override, else its category's, else the main percentage. 0 means the drink is
   * not in the happy hour, whichever level said so: a category left out leaves its drinks out, unless a drink has an
   * override of its own.
   *
   * `category` is 'signature' or 'classic' for a Cocktail, or a Category's id for a MenuItem; `drink` is the Cocktail's
   * or the MenuItem's id. Either may be one the happy hour has no override for.
   */
  percentFor({ category, drink }: { readonly category: string; readonly drink: string }): number {
    return this._drinks.get(drink) ?? this._categories.get(category) ?? this._discountPercent;
  }

  /**
   * The old happy hour as the live site still reads it (#65, H13): the first weekday, Monday first, that has a window,
   * and the main percentage. Undefined when the happy hour is off or no night has a window.
   */
  asOneWindow(): OneWindowHappyHour | undefined {
    if (!this._on) return undefined;
    for (const weekday of WEEKDAYS) {
      const window = this._week[weekday];
      if (window !== null) return { window, discountPercent: this._discountPercent };
    }
    return undefined;
  }

  /**
   * This happy hour without the overrides of what is no longer there: an override of a category or a drink that was
   * deleted has nothing to keep (#65, H5). Everything else is as it was.
   */
  withoutUnknown({ categoryKeys, drinkIds }: KnownKeys): HappyHour {
    return new HappyHour({
      on: this._on,
      week: this._week,
      discountPercent: this._discountPercent,
      note: this._note,
      categories: new Map([...this._categories].filter(([key]) => categoryKeys.has(key))),
      drinks: new Map([...this._drinks].filter(([id]) => drinkIds.has(id))),
    });
  }
}
