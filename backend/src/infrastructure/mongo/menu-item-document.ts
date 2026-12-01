import type { MenuItem } from '../../domain/categories/category.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';

/**
 * A MenuItem as it is kept, embedded in the document of the list it is in (a Category's, a Special night's Own
 * group's), with the id that keeps it the same item.
 */
export interface MenuItemDocument {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly note: PlainLocalizedText | null;
  /** Whole euro cents; null while the price is unconfirmed. The unit is in the name, since a number doesn't say it. */
  readonly priceCents: number | null;
  readonly hidden: boolean;
}

export function toMenuItemDocument(item: MenuItem): MenuItemDocument {
  return {
    id: item.id,
    name: item.name.toPlain(),
    note: item.note?.toPlain() ?? null,
    priceCents: item.price?.cents ?? null,
    hidden: item.hidden,
  };
}

/** The way back, through the domain's own factories: a stored item that breaks a rule is refused. Its id stays. */
export function toMenuItem(document: MenuItemDocument): MenuItem {
  return {
    id: document.id,
    name: LocalizedText.of(document.name),
    note: document.note === null ? null : LocalizedText.of(document.note),
    price: document.priceCents === null ? null : Money.ofCents(document.priceCents),
    hidden: document.hidden,
  };
}
