import type { NightForAdmin, NightForGuests } from '../../../application/special-nights/special-night-service.ts';
import type { MenuItem } from '../../../domain/categories/category.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { Section } from '../../../domain/categories/section.ts';
import type { CocktailOnTheNight, RegularPart } from '../../../domain/special-nights/guest-menu.ts';
import type { OwnGroup, Pick, PickKind } from '../../../domain/special-nights/special-night-menu.ts';
import { publicCategoriesJson, publicCategoryJson, type PublicCategoryJson } from '../categories/category-json.ts';
import { publicCocktailJson, type PublicCocktailJson } from '../cocktails/cocktail-json.ts';
import { adminMenuItemJson, publicMenuItemJson, type AdminMenuItemJson, type PublicMenuItemJson } from '../menu-items/menu-item-json.ts';
import { photoJson, type PhotoJson } from '../photos/photo-json.ts';

// How Special nights look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself.

/** An Own group as the admin panel gets it: its id, and every one of its MenuItems, hidden ones included, with theirs. */
export interface AdminOwnGroupJson {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  readonly items: readonly AdminMenuItemJson[];
}

/** A Pick, as the admin panel gets it and sends it: what it is of, that one's id, and a Cocktail's Night price. */
export interface PickJson {
  readonly kind: PickKind;
  readonly id: string;
  /** Whole euro cents; null for the Cocktail's own price, and always for a Category. */
  readonly nightPrice: number | null;
}

/** A Special night as the admin panel gets it. */
export interface AdminSpecialNightJson {
  readonly id: string;
  readonly title: PlainLocalizedText;
  /** null when it has none. */
  readonly shortText: PlainLocalizedText | null;
  /** Its Own groups and its Picks, each in the Admin's order: as the admin panel sends them back, ids and all. */
  readonly menu: { readonly ownGroups: readonly AdminOwnGroupJson[]; readonly picks: readonly PickJson[] };
  /** Whether guests see the regular menu too, under its own (#59). Always there; false for a night stored before #59. */
  readonly showsRegularMenu: boolean;
  /** Always there: a Special night never is without its Banner. */
  readonly banner: PhotoJson;
  /** Whether it is the night that is On (#49): at most one is. */
  readonly on: boolean;
}

/** An Own group on the wire, to the admin panel or to guests alike, its MenuItems each written by `itemJson`. */
const ownGroupJson = <ItemJson>(group: OwnGroup, itemJson: (item: MenuItem) => ItemJson) => ({
  id: group.id,
  name: group.name.toPlain(),
  servingSize: group.servingSize?.toPlain() ?? null,
  items: group.items.map(itemJson),
});

const adminOwnGroupJson = (group: OwnGroup): AdminOwnGroupJson => ownGroupJson(group, adminMenuItemJson);

const pickJson = (pick: Pick): PickJson => ({ kind: pick.kind, id: pick.id, nightPrice: pick.nightPrice?.cents ?? null });

export function adminSpecialNightJson({ night, on }: NightForAdmin): AdminSpecialNightJson {
  return {
    id: night.id,
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    menu: { ownGroups: night.ownGroups.map(adminOwnGroupJson), picks: night.picks.map(pickJson) },
    showsRegularMenu: night.showsRegularMenu,
    banner: photoJson(night.banner),
    on,
  };
}

/** An Own group as guests get it: its id (the anchor of its part of the menu page) and the MenuItems they see. */
export interface GuestOwnGroupJson {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  readonly items: readonly PublicMenuItemJson[];
}

/**
 * The regular menu under a night's own, as guests get it (#59): exactly what GET /public/cocktails answers (the flat
 * list) and what GET /public/categories answers (by Section), written by the same code, less what the night picks. So
 * the site draws it with the regular menu's own code, as it draws the regular menu.
 */
export interface GuestRegularPartJson {
  readonly cocktails: readonly PublicCocktailJson[];
  readonly categories: Readonly<Record<Section, readonly PublicCategoryJson[]>>;
}

/**
 * A Special night as guests get it (#49): what the menu page shows in place of the regular menu. Its menu is the Guest
 * menu, each part in its fixed place, in the parts' own words: a picked Cocktail as GET /public/cocktails writes one
 * (its slug the anchor of its card), its `price` the one guests pay on the night; a picked Category as GET
 * /public/categories writes one. So the site draws them with the regular menu's own code. Under them, while the night
 * shows it, the regular menu (#59).
 */
export interface GuestSpecialNightJson {
  readonly title: PlainLocalizedText;
  /** null when it has none. */
  readonly shortText: PlainLocalizedText | null;
  readonly banner: PhotoJson;
  readonly menu: {
    readonly ownGroups: readonly GuestOwnGroupJson[];
    readonly signatureCocktails: readonly PublicCocktailJson[];
    readonly classicCocktails: readonly PublicCocktailJson[];
    readonly categories: readonly PublicCategoryJson[];
    /** The regular menu under the night's own while the night shows it (#59); null while it shows only its own. */
    readonly regular: GuestRegularPartJson | null;
  };
}

/** A picked Cocktail as guests get it: as the regular menu has it, at its price on the night. */
const cocktailOnTheNightJson = ({ cocktail, price }: CocktailOnTheNight): PublicCocktailJson => ({
  ...publicCocktailJson(cocktail),
  price: price.cents,
});

/** The regular menu under the night's own, in the regular menu's words (publicCocktailJson, publicCategoriesJson). */
const regularPartJson = ({ cocktails, categories }: RegularPart): GuestRegularPartJson => ({
  cocktails: cocktails.map(publicCocktailJson),
  categories: publicCategoriesJson(categories),
});

/** A night as guests see it: the night that is On (GET /public/special-night), or (#50) any night, previewed. */
export function guestSpecialNightJson({ night, menu }: NightForGuests): GuestSpecialNightJson {
  return {
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    banner: photoJson(night.banner),
    menu: {
      ownGroups: menu.ownGroups.map((group): GuestOwnGroupJson => ownGroupJson(group, publicMenuItemJson)),
      signatureCocktails: menu.signatureCocktails.map(cocktailOnTheNightJson),
      classicCocktails: menu.classicCocktails.map(cocktailOnTheNightJson),
      categories: menu.categories.map(publicCategoryJson),
      regular: menu.regular === null ? null : regularPartJson(menu.regular),
    },
  };
}
