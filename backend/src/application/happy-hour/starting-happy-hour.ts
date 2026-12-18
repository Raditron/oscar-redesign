import { HappyHour } from '../../domain/happy-hour/happy-hour.ts';
import type { HappyHourRepository } from '../../domain/happy-hour/happy-hour-repository.ts';
import { STARTING_ONE_WINDOW } from '../../domain/happy-hour/one-window-happy-hour.ts';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';

/**
 * The happy hour a bar starts from (#65, H12): on, every weekday the window the stored VenueSettings were saved with
 * before the happy hour became its own (when they hold one), at that percentage; else 18:00–20:00, 50 %. So the live
 * site reads as it did on the first deploy.
 */
export async function startingHappyHour(venueSettings: VenueSettingsRepository): Promise<HappyHour> {
  return HappyHour.startingFrom((await venueSettings.findOldHappyHour()) ?? STARTING_ONE_WINDOW);
}

/**
 * Stores the starting happy hour when none is kept; with one, changes nothing, so what an Admin saved stays, switched off
 * included. Run once as a backend starts (composition-root.ts's prepareDatabase), as addStartingSections is. Why, and what
 * it costs: ARCHITECTURE.md, "Happy hour: the API".
 */
export async function addStartingHappyHour({
  happyHours,
  venueSettings,
}: {
  readonly happyHours: HappyHourRepository;
  readonly venueSettings: VenueSettingsRepository;
}): Promise<void> {
  if ((await happyHours.find()) !== undefined) return;
  // two backends starting at once both get here: addIfAbsent keeps the first
  await happyHours.addIfAbsent(await startingHappyHour(venueSettings));
}
