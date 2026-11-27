import type { Slug } from '../shared/slug.ts';
import type { Cocktail } from './cocktail.ts';

/**
 * The collection of every Cocktail, hidden ones included. An interface, declared here in the domain beside its
 * aggregate, like every repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Cocktails, never parts of one: the aggregate is the unit of change.
 */
export interface CocktailRepository {
  /** Every Cocktail, in no particular order. */
  findAll(): Promise<Cocktail[]>;
  /** The Cocktail with that id, or undefined when there is none. */
  findById(id: string): Promise<Cocktail | undefined>;
  /** The Cocktail that has that slug, or undefined when none does. */
  findBySlug(slug: Slug): Promise<Cocktail | undefined>;
  /** Stores the Cocktail as it is now: added when it is new, replaced when it isn't. The last save wins. */
  save(cocktail: Cocktail): Promise<void>;
  /** Removes the Cocktail with that id; false when there was none. */
  delete(id: string): Promise<boolean>;
}
