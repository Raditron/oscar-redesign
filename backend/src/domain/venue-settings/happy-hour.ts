import { DomainError } from '../shared/domain-error.ts';
import { TimeOfDay } from '../shared/time-of-day.ts';

/** A discount that isn't a whole percentage from 1 to 100. */
export class InvalidDiscountPercentError extends DomainError {
  override readonly name = 'InvalidDiscountPercentError';

  constructor(percent: number) {
    super(`A happy hour discount is a whole percentage from 1 to 100, not ${percent}.`);
  }
}

/** A HappyHour that doesn't start at noon or later and end after it starts, on the same evening. */
export class InvalidHappyHourTimesError extends DomainError {
  override readonly name = 'InvalidHappyHourTimesError';

  constructor(from: TimeOfDay, to: TimeOfDay) {
    super(
      `Happy hour must start at noon or later and end after it starts, on the same evening, not from ${from.toString()} to ${to.toString()}.`,
    );
  }
}

/** The earliest a HappyHour starts: before it, a time is the small hours of the night before, not an evening. */
const NOON = TimeOfDay.parse('12:00');

/** What an Admin says about the HappyHour. */
export interface HappyHourDetails {
  readonly from: TimeOfDay;
  readonly to: TimeOfDay;
  /** 50 for 50 % off. */
  readonly discountPercent: number;
}

/**
 * The daily window, from one time to another, when drinks are discounted, with the discount as a percentage from 1
 * to 100. Every evening the same.
 *
 * It starts at noon or later and ends after it starts, on the same evening, never across midnight nor after it: the
 * site's open-now line reads it that way (js/main.js, OC.status, compares the minutes since that evening's midnight,
 * and counts a time after midnight as the night before's), so a window across or after midnight would never show
 * there.
 */
export class HappyHour {
  private readonly _from: TimeOfDay;
  private readonly _to: TimeOfDay;
  private readonly _discountPercent: number;

  private constructor({ from, to, discountPercent }: HappyHourDetails) {
    this._from = from;
    this._to = to;
    this._discountPercent = discountPercent;
  }

  /**
   * Refuses with InvalidDiscountPercentError a discount that isn't a whole number from 1 to 100, and with
   * InvalidHappyHourTimesError a `from` before noon, or one that isn't before `to`.
   */
  static of(details: HappyHourDetails): HappyHour {
    if (!Number.isInteger(details.discountPercent) || details.discountPercent < 1 || details.discountPercent > 100) {
      throw new InvalidDiscountPercentError(details.discountPercent);
    }
    if (details.from.isBefore(NOON) || !details.from.isBefore(details.to)) {
      throw new InvalidHappyHourTimesError(details.from, details.to);
    }
    return new HappyHour(details);
  }

  get from(): TimeOfDay {
    return this._from;
  }

  get to(): TimeOfDay {
    return this._to;
  }

  get discountPercent(): number {
    return this._discountPercent;
  }
}
