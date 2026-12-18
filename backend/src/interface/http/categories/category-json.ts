import type { SectionWithCategories } from '../../../domain/categories/category-lists.ts';
import type { Category } from '../../../domain/categories/category.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import { adminMenuItemJson, publicMenuItemJson, type AdminMenuItemJson, type PublicMenuItemJson } from '../menu-items/menu-item-json.ts';
import { publicSectionJson, type PublicSectionJson } from '../sections/section-json.ts';

// How Categories look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/** A Category as guests get it from GET /public/categories: its visible items only, in order. */
export interface PublicCategoryJson {
  /** Which Category it is: what a happy hour's Discount override names it by (#65). */
  readonly id: string;
  readonly slug: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  readonly items: readonly PublicMenuItemJson[];
}

/**
 * A Category as the admin panel gets it: with its id, its Section's id and its position, and every item, hidden ones
 * included.
 */
export interface AdminCategoryJson extends Omit<PublicCategoryJson, 'items'> {
  readonly id: string;
  readonly section: string;
  readonly position: number;
  readonly items: readonly AdminMenuItemJson[];
}

export function publicCategoryJson(category: Category): PublicCategoryJson {
  return {
    id: category.id,
    slug: category.slug.toString(),
    name: category.name.toPlain(),
    servingSize: category.servingSize?.toPlain() ?? null,
    items: category.itemsShownToGuests().map(publicMenuItemJson),
  };
}

export function adminCategoryJson(category: Category): AdminCategoryJson {
  return {
    id: category.id,
    slug: category.slug.toString(),
    section: category.section,
    name: category.name.toPlain(),
    servingSize: category.servingSize?.toPlain() ?? null,
    position: category.position.value,
    items: category.items.map(adminMenuItemJson),
  };
}

/** A Section as guests get it in GET /public/categories (#60): what the menu page draws it by, and its Categories. */
export interface PublicSectionWithCategoriesJson extends PublicSectionJson {
  readonly categories: readonly PublicCategoryJson[];
}

/**
 * The ids of the three Sections the menu had before #60, which GET /public/categories still answers under keys of
 * their own: the site from before #60 reads them, and it stays live until the new one is uploaded by FTP (the backend
 * deploys first). #64 removes them, once the new site is up.
 */
const OLD_KEYS = ['shots', 'sets', 'spirits'] as const;

/**
 * The answer of GET /public/categories: `sections`, every Section in the Admin's order (empty ones too: the site hides
 * them), each with its Categories in order; and, for the site from before #60, `shots`, `sets` and `spirits`, the
 * Categories of the Section with that id, empty once it is gone. Only the Categories: the menu page asks GET
 * /public/cocktails for the rest. The regular menu under a Special night is written by this same code.
 */
export interface PublicCategoriesJson {
  readonly shots: readonly PublicCategoryJson[];
  readonly sets: readonly PublicCategoryJson[];
  readonly spirits: readonly PublicCategoryJson[];
  readonly sections: readonly PublicSectionWithCategoriesJson[];
}

export function publicCategoriesJson(sectionsWithCategories: readonly SectionWithCategories[]): PublicCategoriesJson {
  const sections = sectionsWithCategories.map(({ section, categories }): PublicSectionWithCategoriesJson => ({
    ...publicSectionJson(section),
    categories: categories.map(publicCategoryJson),
  }));
  // The old keys stay until #64.
  const oldKey = (id: (typeof OLD_KEYS)[number]) => sections.find((section) => section.id === id)?.categories ?? [];
  return { shots: oldKey('shots'), sets: oldKey('sets'), spirits: oldKey('spirits'), sections };
}
