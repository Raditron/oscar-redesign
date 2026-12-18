import { TimeOfDay } from '../shared/time-of-day.ts';
import { HappyHourWindow } from './happy-hour-window.ts';

/**
 * The happy hour as it was before #65: one window, every night, with one percentage. Kept as a plain pair because the
 * site as it is live still reads exactly this (GET /public/venue-settings), and because a HappyHour starts from it
 * (startingHappyHour).
 */
export interface OneWindowHappyHour {
  readonly window: HappyHourWindow;
  /** 50 for 50 % off. */
  readonly discountPercent: number;
}

/** What the bar had when it had no say: 18:00–20:00, 50 % off. The old site's answer when there is nothing better. */
export const STARTING_ONE_WINDOW: OneWindowHappyHour = {
  window: HappyHourWindow.of({ from: TimeOfDay.parse('18:00'), to: TimeOfDay.parse('20:00') }),
  discountPercent: 50,
};
