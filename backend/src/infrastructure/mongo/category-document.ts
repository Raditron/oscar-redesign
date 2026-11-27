import { Category, type MenuItem } from '../../domain/categories/category.ts';
import { parseSection } from '../../domain/categories/section.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';
import { Position } from '../../domain/shared/position.ts';
import { Slug } from '../../domain/shared/slug.ts';
import { restoring } from './restoring.ts';

/** One MenuItem inside its Category's document: an embedded part, with the id that keeps it the same item. */
export interface MenuItemDocument {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly note: PlainLocalizedText | null;
  /** Whole euro cents; null while the price is unconfirmed. The unit is in the name, since a number doesn't say it. */
  readonly priceCents: number | null;
  readonly hidden: boolean;
}

/**
 * How a Category is kept in the `categories` collection: one document per Category, its MenuItems embedded in the
 * order the bar chose. The Category is the unit of change, so it is loaded and replaced whole, and an item is never
 * reached any other way. As with every document, its shape is a storage decision and the Category's is a domain one.
 */
export interface CategoryDocument {
  /** The Category's own id: the domain makes it, so MongoDB doesn't need to. */
  readonly _id: string;
  readonly slug: string;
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
    servingSize: category.servingSize === null ? null : category.servingSize.toPlain(),
    position: category.position.value,
    items: category.items.map((item) => ({
      id: item.id,
      name: item.name.toPlain(),
      note: item.note === null ? null : item.note.toPlain(),
      priceCents: item.price === null ? null : item.price.cents,
      hidden: item.hidden,
    })),
  };
}

/** The way back goes through the domain's own factories (see `restoring`), and keeps every item's id. */
export function toCategory(document: CategoryDocument): Category {
  return restoring('categories', document._id, () =>
    Category.restore({
      id: document._id,
      details: {
        slug: Slug.parse(document.slug),
        section: parseSection(document.section),
        name: LocalizedText.of(document.name),
        servingSize: document.servingSize === null ? null : LocalizedText.of(document.servingSize),
        position: Position.of(document.position),
      },
      items: document.items.map(toMenuItem),
    }),
  );
}

function toMenuItem(item: MenuItemDocument): MenuItem {
  return {
    id: item.id,
    name: LocalizedText.of(item.name),
    note: item.note === null ? null : LocalizedText.of(item.note),
    price: item.priceCents === null ? null : Money.ofCents(item.priceCents),
    hidden: item.hidden,
  };
}
