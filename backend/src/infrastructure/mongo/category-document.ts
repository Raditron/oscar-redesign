import { Category } from '../../domain/categories/category.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Position } from '../../domain/shared/position.ts';
import { Slug } from '../../domain/shared/slug.ts';
import { toMenuItem, toMenuItemDocument, type MenuItemDocument } from './menu-item-document.ts';
import { restoring } from './restoring.ts';

/**
 * How a Category is kept in the `categories` collection: one document per Category, its MenuItems embedded in the
 * order the bar chose. The Category is the unit of change, so it is loaded and replaced whole, and an item is never
 * reached any other way. As with every document, its shape is a storage decision and the Category's is a domain one.
 */
export interface CategoryDocument {
  /** The Category's own id: the domain makes it, so MongoDB doesn't need to. */
  readonly _id: string;
  readonly slug: string;
  /** The id of its Section: 'shots', 'sets' or 'spirits' for every Category stored before #60. */
  readonly section: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  readonly position: number;
  readonly items: readonly MenuItemDocument[];
}

export function toCategoryDocument(category: Category): CategoryDocument {
  return {
    _id: category.id,
    slug: category.slug.toString(),
    section: category.section,
    name: category.name.toPlain(),
    servingSize: category.servingSize?.toPlain() ?? null,
    position: category.position.value,
    items: category.items.map(toMenuItemDocument),
  };
}

/** The way back goes through the domain's own factories (see `restoring`), and keeps every item's id. */
export function toCategory(document: CategoryDocument): Category {
  return restoring('categories', document._id, () =>
    Category.restore({
      id: document._id,
      details: {
        slug: Slug.parse(document.slug),
        // not checked against the Sections as it is read (#60): one whose Section is gone still loads, and the menu
        // leaves it out (category-lists.ts)
        section: document.section,
        name: LocalizedText.of(document.name),
        servingSize: document.servingSize === null ? null : LocalizedText.of(document.servingSize),
        position: Position.of(document.position),
      },
      items: document.items.map(toMenuItem),
    }),
  );
}
