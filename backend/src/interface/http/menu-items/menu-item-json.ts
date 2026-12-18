import type { MenuItem } from '../../../domain/categories/category.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';

// How a MenuItem looks on the wire, a Category's or a Special night's Own group's (#48) alike: what the Categories' and
// the Special nights' answers share.

/** A MenuItem as guests get it: only what the menu shows. */
export interface PublicMenuItemJson {
  /** Which item it is: what a happy hour's Discount override names it by (#65). */
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly note: PlainLocalizedText | null;
  /** Whole euro cents; null while unconfirmed (guests see "—"). */
  readonly price: number | null;
}

/** A MenuItem as the admin panel gets it: also whether it is hidden. */
export interface AdminMenuItemJson extends PublicMenuItemJson {
  readonly hidden: boolean;
}

export const publicMenuItemJson = (item: MenuItem): PublicMenuItemJson => ({
  id: item.id,
  name: item.name.toPlain(),
  note: item.note?.toPlain() ?? null,
  price: item.price?.cents ?? null,
});

export const adminMenuItemJson = (item: MenuItem): AdminMenuItemJson => ({
  ...publicMenuItemJson(item),
  hidden: item.hidden,
});
