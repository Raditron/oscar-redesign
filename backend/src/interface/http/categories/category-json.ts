import type { Category } from '../../../domain/categories/category.ts';
import type { Section } from '../../../domain/categories/section.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import { adminMenuItemJson, publicMenuItemJson, type AdminMenuItemJson, type PublicMenuItemJson } from '../menu-items/menu-item-json.ts';

// How Categories look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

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

export function publicCategoryJson(category: Category): PublicCategoryJson {
  return {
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
