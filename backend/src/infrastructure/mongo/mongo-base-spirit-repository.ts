import { MongoServerError, type Collection, type Db } from 'mongodb';
import type { BaseSpirit } from '../../domain/base-spirits/base-spirit.ts';
import type { BaseSpiritRepository } from '../../domain/base-spirits/base-spirit-repository.ts';
import { toBaseSpirit, toBaseSpiritDocument, type BaseSpiritDocument } from './base-spirit-document.ts';

/** MongoDB's code for a write refused because the key it names is taken. */
const DUPLICATE_KEY = 11000;

/**
 * Adapter: the BaseSpiritRepository, kept in MongoDB's `baseSpirits` collection, one document per Base spirit. It speaks
 * documents to MongoDB and Base spirits to everyone else; base-spirit-document.ts translates between the two.
 */
export class MongoBaseSpiritRepository implements BaseSpiritRepository {
  private readonly collection: Collection<BaseSpiritDocument>;

  constructor(db: Db) {
    this.collection = db.collection<BaseSpiritDocument>('baseSpirits');
  }

  async findAll(): Promise<BaseSpirit[]> {
    const documents = await this.collection.find().toArray();
    return documents.map(toBaseSpirit);
  }

  async findById(id: string): Promise<BaseSpirit | undefined> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? undefined : toBaseSpirit(document);
  }

  async save(spirit: BaseSpirit): Promise<void> {
    await this.collection.replaceOne({ _id: spirit.id }, toBaseSpiritDocument(spirit), { upsert: true });
  }

  async addIfAbsent(spirit: BaseSpirit): Promise<void> {
    const { _id, ...rest } = toBaseSpiritDocument(spirit);
    try {
      // $setOnInsert writes only when the upsert adds the document: one already there, renamed or moved by an Admin, is
      // left as it is.
      await this.collection.updateOne({ _id }, { $setOnInsert: rest }, { upsert: true });
    } catch (error) {
      // Two upserts of one id at the same instant can both try to add it; the one that loses finds it there, as wanted.
      // (MongoDB retries such an upsert itself; this is for a server that doesn't.)
      if (!(error instanceof MongoServerError && error.code === DUPLICATE_KEY)) throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
