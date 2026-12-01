import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { OwnGroup, Pick, PickKind } from '../../../domain/special-nights/special-night-menu.ts';
import type { SpecialNight } from '../../../domain/special-nights/special-night.ts';
import { adminMenuItemJson, type AdminMenuItemJson } from '../menu-items/menu-item-json.ts';
import { photoJson, type PhotoJson } from '../photos/photo-json.ts';

// How Special nights look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself. (#49 says which night is on, apart from the nights themselves.)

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
  /** Always there: a Special night never is without its Banner. */
  readonly banner: PhotoJson;
}

const adminOwnGroupJson = (group: OwnGroup): AdminOwnGroupJson => ({
  id: group.id,
  name: group.name.toPlain(),
  servingSize: group.servingSize?.toPlain() ?? null,
  items: group.items.map(adminMenuItemJson),
});

const pickJson = (pick: Pick): PickJson => ({ kind: pick.kind, id: pick.id, nightPrice: pick.nightPrice?.cents ?? null });

export function adminSpecialNightJson(night: SpecialNight): AdminSpecialNightJson {
  return {
    id: night.id,
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    menu: { ownGroups: night.ownGroups.map(adminOwnGroupJson), picks: night.picks.map(pickJson) },
    banner: photoJson(night.banner),
  };
}
