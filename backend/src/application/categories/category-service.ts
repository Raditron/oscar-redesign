import { Category, type CategoryDetails } from '../../domain/categories/category.ts';
import { groupedBySection, inMenuOrder } from '../../domain/categories/category-lists.ts';
import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import type { Section } from '../../domain/categories/section.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { dropFromEveryNight } from '../special-nights/drop-picks.ts';
import { CategoryNotFoundError } from './category-errors.ts';

/** What the service is built from: where the Categories are kept, and the Special nights. */
export interface CategoryServiceParts {
  readonly categories: CategoryRepository;
  /** The Special nights, whose menus may pick a Category: a deleted one is taken off them. */
  readonly nights: SpecialNightRepository;
}

/**
 * The use cases for Categories, one method each. A service orchestrates: it loads and saves through the
 * CategoryRepository and leaves every rule to the domain: the Category refuses a bad item list and keeps its items,
 * category-lists.ts orders the Categories, and "no two share a slug" is asked of the repository here, since it is
 * about all the Categories at once.
 */
export class CategoryService {
  private readonly categories: CategoryRepository;
  /** The Special nights, whose menus may pick a Category: a deleted one is taken off them. */
  private readonly nights: SpecialNightRepository;

  constructor({ categories, nights }: CategoryServiceParts) {
    this.categories = categories;
    this.nights = nights;
  }

  /** What the admin panel lists: every Category, items hidden or not, in the menu's order. */
  async listForAdmin(): Promise<Category[]> {
    return inMenuOrder(await this.categories.findAll());
  }

  /**
   * What guests see: every Section with its Categories in order. The items guests don't see are left off by the
   * answer (a Category knows which are `itemsShownToGuests`).
   */
  async bySectionForGuests(): Promise<Record<Section, Category[]>> {
    return groupedBySection(await this.categories.findAll());
  }

  /** Throws DuplicateSlugError when another Category has the slug. */
  async add(details: CategoryDetails): Promise<Category> {
    const category = Category.create(details);
    await this.refuseSlugOfAnother(category);
    await this.categories.save(category);
    return category;
  }

  /** Throws CategoryNotFoundError when there is no Category with that id, DuplicateSlugError when another has the slug. */
  async edit({ id, details }: { readonly id: string; readonly details: CategoryDetails }): Promise<Category> {
    const category = await this.categories.findById(id);
    if (category === undefined) throw new CategoryNotFoundError();
    category.edit(details);
    await this.refuseSlugOfAnother(category);
    await this.categories.save(category);
    return category;
  }

  /**
   * Deletes the Category; then takes it off every Special night that picked it (dropFromEveryNight). Throws
   * CategoryNotFoundError when there is no Category with that id, but only once it is taken off the nights all the
   * same: a delete whose drop failed part-way, asked again, finishes it.
   */
  async delete(id: string): Promise<void> {
    const deleted = await this.categories.delete(id);
    await dropFromEveryNight({ nights: this.nights, picked: { kind: 'category', id } });
    if (!deleted) throw new CategoryNotFoundError();
  }

  /** Nothing is saved before this passes, so a refused Category leaves the stored one as it was. */
  private async refuseSlugOfAnother(category: Category): Promise<void> {
    refuseSlugHeldByAnother(await this.categories.findBySlug(category.slug), category.id);
  }
}
