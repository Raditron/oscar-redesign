// Special nights for the domain tests, built with the domain's own factories: no HTTP, no database. (The API tests'
// Special nights are in special-nights.ts.)
import type { MenuItemDetails } from '../../src/domain/categories/category.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import type { OwnGroupDetails, SpecialNightMenuDetails } from '../../src/domain/special-nights/special-night-menu.ts';
import { SpecialNight } from '../../src/domain/special-nights/special-night.ts';

/** A text that reads the same in both languages, as a name in a test often does. */
export const text = (both: string) => LocalizedText.of({ bg: both, en: both });

/** A Banner, 1920 × 640, in the file named `file`. */
export const bannerIn = (file = 'banner.webp') =>
  Photo.of({ file, width: 1920, height: 640, alt: LocalizedText.of({ bg: 'Тикви на бара', en: 'Pumpkins on the bar' }) });

/** A new Own group (no id yet), named the same in both languages, with no Serving size and the MenuItems given. */
export const group = (name: string, items: readonly MenuItemDetails[]): OwnGroupDetails => ({
  id: null,
  name: text(name),
  servingSize: null,
  items,
});

/** A new Special night, Halloween, with no short text and the menu given, showing the regular menu too only if told (#59). */
export const nightWith = (menu: SpecialNightMenuDetails, { showsRegularMenu = false } = {}) =>
  SpecialNight.create({ details: { title: text('Halloween'), shortText: null, menu, showsRegularMenu }, banner: bannerIn() });
