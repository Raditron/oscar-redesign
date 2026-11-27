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
}
