import type { Collection, Db } from 'mongodb';
import type { Cocktail } from '../../domain/cocktails/cocktail.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import type { Slug } from '../../domain/shared/slug.ts';
import { toCocktail, toCocktailDocument, type CocktailDocument } from './cocktail-document.ts';

/**
 * Adapter: the CocktailRepository, kept in MongoDB's `cocktails` collection, one document per Cocktail. It speaks
 * documents to MongoDB and Cocktails to everyone else; cocktail-document.ts translates between the two.
 */
export class MongoCocktailRepository implements CocktailRepository {
  private readonly collection: Collection<CocktailDocument>;

  constructor(db: Db) {
    this.collection = db.collection<CocktailDocument>('cocktails');
  }

  async findAll(): Promise<Cocktail[]> {
    const documents = await this.collection.find().toArray();
    return documents.map(toCocktail);
  }

  async findById(id: string): Promise<Cocktail | undefined> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? undefined : toCocktail(document);
  }

  async findBySlug(slug: Slug): Promise<Cocktail | undefined> {
    const document = await this.collection.findOne({ slug: slug.toString() });
    return document === null ? undefined : toCocktail(document);
  }

  async save(cocktail: Cocktail): Promise<void> {
    await this.collection.replaceOne({ _id: cocktail.id }, toCocktailDocument(cocktail), { upsert: true });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
