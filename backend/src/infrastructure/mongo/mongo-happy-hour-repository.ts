import { MongoServerError, type Collection, type Db } from 'mongodb';
import type { HappyHourRepository } from '../../domain/happy-hour/happy-hour-repository.ts';
import type { HappyHour } from '../../domain/happy-hour/happy-hour.ts';
import { DUPLICATE_KEY } from './duplicate-key.ts';
import { HAPPY_HOUR_ID, toHappyHour, toHappyHourDocument, type HappyHourDocument } from './happy-hour-document.ts';

/**
 * Adapter: the HappyHourRepository, kept in MongoDB's `happyHour` collection as the one document there is (#65). `save`
 * replaces that document, or adds it on the first save: the aggregate is saved whole, and the last save wins.
 */
export class MongoHappyHourRepository implements HappyHourRepository {
  private readonly collection: Collection<HappyHourDocument>;

  constructor(db: Db) {
    this.collection = db.collection<HappyHourDocument>('happyHour');
  }

  async find(): Promise<HappyHour | undefined> {
    const document = await this.collection.findOne({ _id: HAPPY_HOUR_ID });
    return document === null ? undefined : toHappyHour(document);
  }

  async save(happyHour: HappyHour): Promise<void> {
    await this.collection.replaceOne({ _id: HAPPY_HOUR_ID }, toHappyHourDocument(happyHour), { upsert: true });
  }

  async addIfAbsent(happyHour: HappyHour): Promise<void> {
    const { _id, ...rest } = toHappyHourDocument(happyHour);
    try {
      // $setOnInsert writes only when the upsert adds the document: one already there, changed by an Admin, is left as
      // it is.
      await this.collection.updateOne({ _id }, { $setOnInsert: rest }, { upsert: true });
    } catch (error) {
      // Two upserts of one id at the same instant can both try to add it; the one that loses finds it there, as wanted.
      if (!(error instanceof MongoServerError && error.code === DUPLICATE_KEY)) throw error;
    }
  }
}
