// A Special night's menu as guests see it (#48): a rule about the night and the regular menu at once, which neither can
// answer alone, so a plain function beside the aggregate, given the night and the regular menu as it is now.
import { itemsShownToGuests, type Category } from '../categories/category.ts';
import type { Cocktail } from '../cocktails/cocktail.ts';
import type { Money } from '../shared/money.ts';
import type { OwnGroup, Pick, PickKind } from './special-night-menu.ts';
import type { SpecialNight } from './special-night.ts';

/** A picked Cocktail as guests see it on the night: the Cocktail as it is now, and its price on the night. */
export interface CocktailOnTheNight {
  readonly cocktail: Cocktail;
  /** Its Night price when the Pick has one; its own price otherwise. Guests see only this one. */
  readonly price: Money;
}

/**
 * A Special night's menu as guests see it, in the fixed order of its four parts (#46), each in the Admin's order. The
 * Admin orders things inside a part, never the parts.
 */
export interface GuestMenu {
  /** The night's Own groups with a MenuItem guests see, each with only those MenuItems. */
  readonly ownGroups: readonly OwnGroup[];
  /** The picked Signature cocktails guests see: shown as cards, with their photos. */
  readonly signatureCocktails: readonly CocktailOnTheNight[];
  /** The picked Classic cocktails guests see: shown as rows. */
  readonly classicCocktails: readonly CocktailOnTheNight[];
  /**
   * The picked Categories with a MenuItem guests see. Each is the Category itself, as on the regular menu, so its
   * hidden MenuItems stay hidden by its own rule (itemsShownToGuests), and it always shows its own prices.
   */
  readonly categories: readonly Category[];
}

/**
 * What guests see of the night's menu, given the regular menu as it is now: its Cocktails and Categories, every one,
 * hidden ones included. Picks follow the regular menu, live: a change there (a price, a Cocktail made Classic) shows at
 * once, a Cocktail hidden there is left out, and a Pick of something no longer there is passed over (deleting it drops
 * it from every night, but a night saved at the same moment could still name it). A picked Cocktail shows at its Night
 * price when it has one. What guests wouldn't see is left out: a hidden MenuItem, and an Own group or picked Category
 * with no MenuItem to show.
 */
export function guestMenuOf({ night, cocktails, categories }: {
  readonly night: SpecialNight;
  readonly cocktails: readonly Cocktail[];
  readonly categories: readonly Category[];
}): GuestMenu {
  const picked = <T extends { readonly id: string }>(kind: PickKind, all: readonly T[]) => {
    const byId = new Map(all.map((one) => [one.id, one]));
    return night.picks.flatMap((pick: Pick) => {
      const found = pick.kind === kind ? byId.get(pick.id) : undefined;
      return found === undefined ? [] : [{ pick, found }];
    });
  };
  const shownCocktails = picked('cocktail', cocktails)
    .filter(({ found }) => !found.hidden)
    .map(({ pick, found }) => ({ cocktail: found, price: pick.nightPrice ?? found.price }));
  return {
    ownGroups: night.ownGroups
      .map((group) => ({ ...group, items: itemsShownToGuests(group.items) }))
      .filter((group) => group.items.length > 0),
    signatureCocktails: shownCocktails.filter(({ cocktail }) => cocktail.signature),
    classicCocktails: shownCocktails.filter(({ cocktail }) => !cocktail.signature),
    categories: picked('category', categories)
      .map(({ found }) => found)
      .filter((category) => category.itemsShownToGuests().length > 0),
  };
}
