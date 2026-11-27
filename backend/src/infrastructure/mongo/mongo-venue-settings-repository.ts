import type { Collection, Db } from 'mongodb';
import type { VenueSettingsRepository } from '../../domain/venue-settings/venue-settings-repository.ts';
import type { VenueSettings } from '../../domain/venue-settings/venue-settings.ts';
import {
  toVenueSettings,
  toVenueSettingsDocument,
  VENUE_SETTINGS_ID,
  type VenueSettingsDocument,
} from './venue-settings-document.ts';

/**
 * Adapter: the VenueSettingsRepository, kept in MongoDB's `venueSettings` collection as the one document there is.
 * `save` replaces that document, or adds it on the first save: the aggregate is saved whole, and the last save wins.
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
    await this.collection.replaceOne({ _id: VENUE_SETTINGS_ID }, toVenueSettingsDocument(venueSettings), { upsert: true });
  }
}
