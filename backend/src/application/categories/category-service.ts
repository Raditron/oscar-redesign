import { Category, type CategoryDetails } from '../../domain/categories/category.ts';
import { inMenuOrder, inSections, type SectionWithCategories } from '../../domain/categories/category-lists.ts';
import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import { refuseUnknownSection } from '../../domain/sections/category-section-rules.ts';
import type { SectionRepository } from '../../domain/sections/section-repository.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { dropFromEveryNight } from '../special-nights/drop-picks.ts';
import { CategoryNotFoundError } from './category-errors.ts';

/** What the service is built from: where the Categories are kept, the Sections they stand in, and the Special nights. */
export interface CategoryServiceParts {
  readonly categories: CategoryRepository;
  /** The Sections a Category may be in (#60), and the order they stand in. */
  readonly sections: SectionRepository;
  /** The Special nights, whose menus may pick a Category: a deleted one is taken off them. */
  readonly nights: SpecialNightRepository;
}

/**
 * The use cases for Categories, one method each. A service orchestrates: it loads and saves through the
 * CategoryRepository and leaves every rule to the domain: the Category refuses a bad item list and keeps its items,
 * category-lists.ts orders the Categories and stands them in their Sections, refuseUnknownSection (#60) refuses a
 * Category in a Section the list doesn't have, given the Sections it loads, and "no two share a slug" is asked of the
 * repository here, since it is about all the Categories at once.
 */
export class CategoryService {
  private readonly categories: CategoryRepository;
  private readonly sections: SectionRepository;
  /** The Special nights, whose menus may pick a Category: a deleted one is taken off them. */
  private readonly nights: SpecialNightRepository;

  constructor({ categories, sections, nights }: CategoryServiceParts) {
    this.categories = categories;
    this.sections = sections;
    this.nights = nights;
  }

  /** What the admin panel lists: every Category, items hidden or not, in the menu's order. */
  async listForAdmin(): Promise<Category[]> {
    return inMenuOrder(await this.categoriesAndSections());
  }

  /**
   * What guests see: every Section in the Admin's order, each with its Categories in order. The items guests don't see
   * are left off by the answer (a Category knows which are `itemsShownToGuests`).
   */
  async inSectionsForGuests(): Promise<SectionWithCategories[]> {
    return inSections(await this.categoriesAndSections());
  }

  /**
   * Throws UnknownSectionError when its Section isn't on the list, DuplicateSlugError when another Category has the
   * slug.
   */
  async add(details: CategoryDetails): Promise<Category> {
    const category = Category.create(details);
    await this.refuseUnknownSectionOf(category);
    await this.refuseSlugOfAnother(category);
    await this.categories.save(category);
    return category;
  }

  /**
   * Throws CategoryNotFoundError when there is no Category with that id, UnknownSectionError when its Section isn't on
   * the list, DuplicateSlugError when another has the slug.
   */
  async edit({ id, details }: { readonly id: string; readonly details: CategoryDetails }): Promise<Category> {
    const category = await this.categories.findById(id);
    if (category === undefined) throw new CategoryNotFoundError();
    category.edit(details);
    await this.refuseUnknownSectionOf(category);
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

  /** Every Category and every Section, loaded at once. */
  private async categoriesAndSections() {
    const [categories, sections] = await Promise.all([this.categories.findAll(), this.sections.findAll()]);
    return { categories, sections };
  }

  /**
   * Its Section, one on the list as it is now (deleted meanwhile, in another tab, it isn't). Nothing is saved before
   * this passes, so a refused Category leaves the stored one as it was.
   */
  private async refuseUnknownSectionOf(category: Category): Promise<void> {
    refuseUnknownSection({ section: category.section, sections: await this.sections.findAll() });
  }

  /** Nothing is saved before this passes, so a refused Category leaves the stored one as it was. */
  private async refuseSlugOfAnother(category: Category): Promise<void> {
    refuseSlugHeldByAnother(await this.categories.findBySlug(category.slug), category.id);
  }
}
