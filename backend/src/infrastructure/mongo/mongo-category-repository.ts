import type { Collection, Db } from 'mongodb';
import type { Category } from '../../domain/categories/category.ts';
import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import type { Slug } from '../../domain/shared/slug.ts';
import { toCategory, toCategoryDocument, type CategoryDocument } from './category-document.ts';

/**
 * Adapter: the CategoryRepository, kept in MongoDB's `categories` collection, one document per Category with its
 * MenuItems inside. It speaks documents to MongoDB and Categories to everyone else; category-document.ts translates.
 */
export class MongoCategoryRepository implements CategoryRepository {
  private readonly collection: Collection<CategoryDocument>;

  constructor(db: Db) {
    this.collection = db.collection<CategoryDocument>('categories');
  }

  async findAll(): Promise<Category[]> {
    const documents = await this.collection.find().toArray();
    return documents.map(toCategory);
  }

  async findById(id: string): Promise<Category | undefined> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? undefined : toCategory(document);
  }

  async findBySlug(slug: Slug): Promise<Category | undefined> {
    const document = await this.collection.findOne({ slug: slug.toString() });
    return document === null ? undefined : toCategory(document);
  }

  async save(category: Category): Promise<void> {
    await this.collection.replaceOne({ _id: category.id }, toCategoryDocument(category), { upsert: true });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
