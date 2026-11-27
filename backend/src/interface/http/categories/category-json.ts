import type { Category, MenuItem } from '../../../domain/categories/category.ts';
import type { Section } from '../../../domain/categories/section.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';

// How Categories look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/** A MenuItem as guests get it: only what the menu shows. */
export interface PublicMenuItemJson {
  readonly name: PlainLocalizedText;
  readonly note: PlainLocalizedText | null;
  /** Whole euro cents; null while unconfirmed (guests see "—"). */
  readonly price: number | null;
}

/** A MenuItem as the admin panel gets it: with its id, and whether it is hidden. */
export interface AdminMenuItemJson extends PublicMenuItemJson {
  readonly id: string;
  readonly hidden: boolean;
}

/** A Category as guests get it from GET /public/categories: its visible items only, in order. */
export interface PublicCategoryJson {
  readonly slug: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  readonly items: readonly PublicMenuItemJson[];
}

/** A Category as the admin panel gets it: with its id, its Section and its position, and every item, hidden ones included. */
export interface AdminCategoryJson extends Omit<PublicCategoryJson, 'items'> {
  readonly id: string;
  readonly section: Section;
  readonly position: number;
  readonly items: readonly AdminMenuItemJson[];
}

const publicMenuItemJson = (item: MenuItem): PublicMenuItemJson => ({
  name: item.name.toPlain(),
  note: item.note === null ? null : item.note.toPlain(),
  price: item.price === null ? null : item.price.cents,
});

const adminMenuItemJson = (item: MenuItem): AdminMenuItemJson => ({
  id: item.id,
  ...publicMenuItemJson(item),
  hidden: item.hidden,
});

export function publicCategoryJson(category: Category): PublicCategoryJson {
  return {
    slug: category.slug.toString(),
    name: category.name.toPlain(),
    servingSize: category.servingSize === null ? null : category.servingSize.toPlain(),
    items: category.itemsShownToGuests().map(publicMenuItemJson),
  };
}

export function adminCategoryJson(category: Category): AdminCategoryJson {
  return {
    id: category.id,
    slug: category.slug.toString(),
    section: category.section,
    name: category.name.toPlain(),
    servingSize: category.servingSize === null ? null : category.servingSize.toPlain(),
    position: category.position.value,
    items: category.items.map(adminMenuItemJson),
  };
}

/**
 * The answer of GET /public/categories: every Section, each with its Categories in order. Only the Categories: the
 * menu page asks GET /public/cocktails for the rest.
 */
export function publicCategoriesJson(
  bySection: Readonly<Record<Section, readonly Category[]>>,
): Record<Section, PublicCategoryJson[]> {
  return {
    shots: bySection.shots.map(publicCategoryJson),
    sets: bySection.sets.map(publicCategoryJson),
    spirits: bySection.spirits.map(publicCategoryJson),
  };
}
