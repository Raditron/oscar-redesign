import type { Slug } from '../shared/slug.ts';
import type { Category } from './category.ts';

/**
 * The collection of every Category, with its MenuItems inside it. An interface, declared here in the domain beside its
 * aggregate, like every repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Categories, items included, never an item on its own: the Category is the unit of change.
 */
export interface CategoryRepository {
  /** Every Category, in no particular order. */
  findAll(): Promise<Category[]>;
  /** The Category with that id, or undefined when there is none. */
  findById(id: string): Promise<Category | undefined>;
  /** The Category that has that slug, or undefined when none does. */
  findBySlug(slug: Slug): Promise<Category | undefined>;
  /** Stores the Category as it is now: added when it is new, replaced when it isn't. The last save wins. */
  save(category: Category): Promise<void>;
  /** Removes the Category with that id, its items with it; false when there was none. */
  delete(id: string): Promise<boolean>;
}
