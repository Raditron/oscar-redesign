import type { Collection, Db } from 'mongodb';
import type { OneWindowHappyHour } from '../../domain/happy-hour/one-window-happy-hour.ts';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';
import type { VenueSettings } from '../../domain/venue-settings/venue-settings.ts';
import {
  toOldHappyHour,
  toVenueSettings,
  toVenueSettingsFields,
  VENUE_SETTINGS_ID,
  type VenueSettingsDocument,
} from './venue-settings-document.ts';

/**
 * Adapter: the VenueSettingsRepository, kept in MongoDB's `venueSettings` collection as the one document there is.
 * `save` sets every field of the VenueSettings on that document, or adds it on the first save: the aggregate is saved
 * whole, and the last save wins. It sets the fields rather than replacing the document, so the `happyHour` a backend
 * before #65 kept in it is left as it was (see VenueSettingsDocument).
 */
export class MongoVenueSettingsRepository implements VenueSettingsRepository {
  private readonly collection: Collection<VenueSettingsDocument>;

  constructor(db: Db) {
    this.collection = db.collection<VenueSettingsDocument>('venueSettings');
  }

  async find(): Promise<VenueSettings | undefined> {
    const document = await this.collection.findOne({ _id: VENUE_SETTINGS_ID });
    return document === null ? undefined : toVenueSettings(document);
  }

  async save(venueSettings: VenueSettings): Promise<void> {
    await this.collection.updateOne({ _id: VENUE_SETTINGS_ID }, { $set: toVenueSettingsFields(venueSettings) }, { upsert: true });
  }

  async findOldHappyHour(): Promise<OneWindowHappyHour | undefined> {
    const document = await this.collection.findOne({ _id: VENUE_SETTINGS_ID });
    return document === null ? undefined : toOldHappyHour(document);
  }
}
