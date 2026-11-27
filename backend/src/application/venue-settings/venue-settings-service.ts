import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';
import { VenueSettings, type VenueSettingsDetails } from '../../domain/venue-settings/venue-settings.ts';
import { VenueSettingsNotFoundError } from './venue-settings-errors.ts';

/**
 * The use cases for the VenueSettings, one method each. Like every service it orchestrates and decides nothing: the
 * value objects refuse what the bar can't be, and the repository keeps the one VenueSettings there is.
 */
export class VenueSettingsService {
  private readonly venueSettings: VenueSettingsRepository;

  constructor(venueSettings: VenueSettingsRepository) {
    this.venueSettings = venueSettings;
  }

  /** What guests and the admin panel read. Throws VenueSettingsNotFoundError until they are first saved. */
  async get(): Promise<VenueSettings> {
    const saved = await this.venueSettings.find();
    if (saved === undefined) throw new VenueSettingsNotFoundError();
    return saved;
  }

  /** Saves the VenueSettings as given, whole: the first save creates them, every later one takes their place. */
  async replace(details: VenueSettingsDetails): Promise<VenueSettings> {
    const replacement = VenueSettings.of(details);
    await this.venueSettings.save(replacement);
    return replacement;
  }
}
