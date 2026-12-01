import type { Collection, Db } from 'mongodb';
import type { SpecialNight } from '../../domain/special-nights/special-night.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { toSpecialNight, toSpecialNightDocument, type SpecialNightDocument } from './special-night-document.ts';

/**
 * Adapter: the SpecialNightRepository, kept in MongoDB's `specialNights` collection, one document per Special night. It
 * speaks documents to MongoDB and Special nights to everyone else; special-night-document.ts translates between the two.
 */
export class MongoSpecialNightRepository implements SpecialNightRepository {
  private readonly collection: Collection<SpecialNightDocument>;

  constructor(db: Db) {
    this.collection = db.collection<SpecialNightDocument>('specialNights');
  }

  async findAll(): Promise<SpecialNight[]> {
    const documents = await this.collection.find().toArray();
    return documents.map(toSpecialNight);
  }

  async findById(id: string): Promise<SpecialNight | undefined> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? undefined : toSpecialNight(document);
  }

  async save(night: SpecialNight): Promise<void> {
    await this.collection.replaceOne({ _id: night.id }, toSpecialNightDocument(night), { upsert: true });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
