import type { OneWindowHappyHour } from '../happy-hour/one-window-happy-hour.ts';
import type { VenueSettings } from './venue-settings.ts';

/**
 * The one VenueSettings there is, or none before the first save. An interface, declared here in the domain beside its
 * aggregate, like every repository: how it is kept (MongoDB today) is infrastructure's business.
 *
 * There is no id and no list: a singleton is found, and a save replaces it whole.
 */
export interface VenueSettingsRepository {
  /** The VenueSettings as last saved, or undefined before the first save. */
  find(): Promise<VenueSettings | undefined>;
  /** Stores them as they are now, taking the place of the ones before: the last save wins. */
  save(venueSettings: VenueSettings): Promise<void>;
  /**
   * The happy hour the stored VenueSettings were saved with before #65, when it was kept inside them, or undefined when
   * they hold none (never saved, or first saved by a backend from #65 on). A save leaves it as it is, so it stays: the
   * values the old site's happy hour falls back on, and what the starting HappyHour is built from.
   */
  findOldHappyHour(): Promise<OneWindowHappyHour | undefined>;
}
