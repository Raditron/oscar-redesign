import { DomainError } from '../shared/domain-error.ts';
import { TimeOfDay } from '../shared/time-of-day.ts';

/** A HappyHourWindow that doesn't start before it ends, read the way a night's hours are. */
export class InvalidHappyHourWindowError extends DomainError {
  override readonly name = 'InvalidHappyHourWindowError';

  constructor({ from, to }: { readonly from: TimeOfDay; readonly to: TimeOfDay }) {
    super(
      `A happy hour starts before it ends, with a time from 12:00 on being that evening and a time before 12:00 being after midnight; not from ${from.toString()} to ${to.toString()}.`,
    );
  }
}

/** Noon: from it on, a time of a night is that evening's; before it, the small hours after midnight. */
const NOON = TimeOfDay.parse('12:00');

/** Whether the time is of the evening itself, rather than of the small hours after midnight. */
const isEvening = (time: TimeOfDay): boolean => !time.isBefore(NOON);

/**
 * The hours of one night when drinks are discounted: from one time to a later one, written on the weekday of its
 * evening, and allowed to run past midnight (23:00–01:00).
 *
 * It is read the way a night's hours are (the same reading as ServiceNight): a time from 12:00 on is that evening, and
 * a time before 12:00 is after midnight, on the next calendar day. It must start before it ends on that reading. So
 * 18:00–20:00, 23:00–01:00 and 00:30–01:30 (the small hours of that night) are windows, and 10:00–12:00, 20:00–18:00
 * and 18:00–18:00 are not.
 *
 * A value object, kept apart from the bar's hours on purpose: a window may fall on a closed night or reach past closing,
 * and the site shows only the part inside the hours (#65, H3).
 */
export class HappyHourWindow {
  readonly from: TimeOfDay;
  readonly to: TimeOfDay;

  private constructor({ from, to }: { readonly from: TimeOfDay; readonly to: TimeOfDay }) {
    this.from = from;
    this.to = to;
  }

  /** Refuses with InvalidHappyHourWindowError a `from` that doesn't come before `to` on that reading of the night. */
  static of(details: { readonly from: TimeOfDay; readonly to: TimeOfDay }): HappyHourWindow {
    const { from, to } = details;
    // On the same side of noon the times compare as they are; across it, only an evening start and an after-midnight
    // end are in order.
    const startsBeforeItEnds = isEvening(from) === isEvening(to) ? from.isBefore(to) : isEvening(from);
    if (!startsBeforeItEnds) throw new InvalidHappyHourWindowError(details);
    return new HappyHourWindow(details);
  }

  equals(other: HappyHourWindow): boolean {
    return this.from.equals(other.from) && this.to.equals(other.to);
  }
}
