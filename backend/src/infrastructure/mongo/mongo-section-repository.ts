import { MongoServerError, type Collection, type Db } from 'mongodb';
import type { SectionRepository } from '../../domain/sections/section-repository.ts';
import type { Section } from '../../domain/sections/section.ts';
import type { Slug } from '../../domain/shared/slug.ts';
import { DUPLICATE_KEY } from './duplicate-key.ts';
import { toSection, toSectionDocument, type SectionDocument } from './section-document.ts';

/**
 * Adapter: the SectionRepository, kept in MongoDB's `sections` collection, one document per Section (#60). It speaks
 * documents to MongoDB and Sections to everyone else; section-document.ts translates between the two.
 */
export class MongoSectionRepository implements SectionRepository {
  private readonly collection: Collection<SectionDocument>;

  constructor(db: Db) {
    this.collection = db.collection<SectionDocument>('sections');
  }

  async findAll(): Promise<Section[]> {
    const documents = await this.collection.find().toArray();
    return documents.map(toSection);
  }

  async findById(id: string): Promise<Section | undefined> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? undefined : toSection(document);
  }

  async findBySlug(slug: Slug): Promise<Section | undefined> {
    const document = await this.collection.findOne({ slug: slug.toString() });
    return document === null ? undefined : toSection(document);
  }

  async save(section: Section): Promise<void> {
    await this.collection.replaceOne({ _id: section.id }, toSectionDocument(section), { upsert: true });
  }

  async addIfAbsent(section: Section): Promise<void> {
    const { _id, ...rest } = toSectionDocument(section);
    try {
      // $setOnInsert writes only when the upsert adds the document: one already there, changed by an Admin, is left as
      // it is.
      await this.collection.updateOne({ _id }, { $setOnInsert: rest }, { upsert: true });
    } catch (error) {
      // Two upserts of one id at the same instant can both try to add it; the one that loses finds it there, as wanted.
      if (!(error instanceof MongoServerError && error.code === DUPLICATE_KEY)) throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
