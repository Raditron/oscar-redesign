import type { Collection, Db } from 'mongodb';
import type { SpecialNight } from '../../domain/special-nights/special-night.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { toSpecialNight, toSpecialNightDocument, type SpecialNightDocument } from './special-night-document.ts';

/**
 * The On pointer (#49): the one document of the `specialNightOn` collection, which names the night that is On, or none.
 * One document, written whole in one call, so a switch from one night to another is a single write: there is no
 * transaction to make two writes one (one MongoDB server, no replica set), and an `on` flag on each night would take
 * two, between which a reader could see both nights on, or neither.
 */
interface OnDocument {
  readonly _id: 'on';
  /** The On night's id, or null when none is. */
  readonly nightId: string | null;
}

const THE_POINTER = { _id: 'on' } as const;

/**
 * Adapter: the SpecialNightRepository, kept in MongoDB's `specialNights` collection, one document per Special night, and
 * the On pointer in `specialNightOn`. It speaks documents to MongoDB and Special nights to everyone else;
 * special-night-document.ts translates between the two.
 */
export class MongoSpecialNightRepository implements SpecialNightRepository {
  private readonly collection: Collection<SpecialNightDocument>;
  private readonly on: Collection<OnDocument>;

  constructor(db: Db) {
    this.collection = db.collection<SpecialNightDocument>('specialNights');
    this.on = db.collection<OnDocument>('specialNightOn');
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

  async idOfTheNightOn(): Promise<string | null> {
    const pointer = await this.on.findOne(THE_POINTER);
    return pointer?.nightId ?? null;
  }

  async switchOn(id: string): Promise<void> {
    await this.on.replaceOne(THE_POINTER, { ...THE_POINTER, nightId: id }, { upsert: true });
  }

  async switchOff(id: string): Promise<void> {
    // only while it names this night: one that names another (switched on meanwhile) is left as it is
    await this.on.updateOne({ ...THE_POINTER, nightId: id }, { $set: { nightId: null } });
  }
}
