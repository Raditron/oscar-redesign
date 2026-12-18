import type { HappyHourRepository } from '../../domain/happy-hour/happy-hour-repository.ts';
import { STARTING_ONE_WINDOW, type OneWindowHappyHour } from '../../domain/happy-hour/one-window-happy-hour.ts';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';
import { VenueSettings, type VenueSettingsDetails } from '../../domain/venue-settings/venue-settings.ts';
import { VenueSettingsNotFoundError } from './venue-settings-errors.ts';

/**
 * The VenueSettings with the happy hour the site as it is live still reads beside them (#65, H13): one window and one
 * percentage, worked out from the HappyHour. Dropped, with the old site's last use of it, in a follow-up (like #64).
 */
export interface VenueSettingsWithOldHappyHour {
  readonly venueSettings: VenueSettings;
  readonly happyHour: OneWindowHappyHour;
}

/** What the service is built from: where the VenueSettings are kept, and the HappyHour the old site's one is worked out from. */
export interface VenueSettingsServiceParts {
  readonly venueSettings: VenueSettingsRepository;
  readonly happyHours: HappyHourRepository;
}

/**
 * The use cases for the VenueSettings, one method each. Like every service it orchestrates and decides nothing: the
 * value objects refuse what the bar can't be, and the repository keeps the one VenueSettings there is.
 */
export class VenueSettingsService {
  private readonly venueSettings: VenueSettingsRepository;
  private readonly happyHours: HappyHourRepository;

  constructor({ venueSettings, happyHours }: VenueSettingsServiceParts) {
    this.venueSettings = venueSettings;
    this.happyHours = happyHours;
  }

  /** What guests and the admin panel read. Throws VenueSettingsNotFoundError until they are first saved. */
  async get(): Promise<VenueSettingsWithOldHappyHour> {
    const saved = await this.venueSettings.find();
    if (saved === undefined) throw new VenueSettingsNotFoundError();
    return { venueSettings: saved, happyHour: await this.oldHappyHour() };
  }

  /**
   * Saves the VenueSettings as given, whole: the first save creates them, every later one takes their place. The old
   * happy hour an older admin panel may still send along is not part of them, and is never looked at.
   */
  async replace(details: VenueSettingsDetails): Promise<VenueSettingsWithOldHappyHour> {
    const replacement = VenueSettings.of(details);
    await this.venueSettings.save(replacement);
    return { venueSettings: replacement, happyHour: await this.oldHappyHour() };
  }

  /**
   * The first weekday's window and the main percentage of the HappyHour, while it is on and has a window. Otherwise the
   * last one the VenueSettings were saved with before #65, or the bar's own 18:00–20:00, 50 % on a database that never
   * had one: the old site reads a happy hour from this answer whatever the bar has set.
   */
  private async oldHappyHour(): Promise<OneWindowHappyHour> {
    const current = (await this.happyHours.find())?.asOneWindow();
    return current ?? (await this.venueSettings.findOldHappyHour()) ?? STARTING_ONE_WINDOW;
  }
}
