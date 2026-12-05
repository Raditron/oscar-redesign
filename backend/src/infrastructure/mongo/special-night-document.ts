import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';
import { parsePickKind, type OwnGroup, type Pick } from '../../domain/special-nights/special-night-menu.ts';
import { SpecialNight } from '../../domain/special-nights/special-night.ts';
import { toMenuItem, toMenuItemDocument, type MenuItemDocument } from './menu-item-document.ts';
import { toPhoto, toPhotoDocument, type PhotoDocument } from './photo-document.ts';
import { restoring } from './restoring.ts';

/** An Own group inside its night's document: an embedded part, with the id that keeps it the same group. */
interface OwnGroupDocument {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly servingSize: PlainLocalizedText | null;
  /** Kept as a Category's items are. */
  readonly items: readonly MenuItemDocument[];
}

/** A Pick inside its night's document: what it is of, and that one's id; never a copy of it. */
interface PickDocument {
  readonly kind: string;
  readonly id: string;
  /** Whole euro cents; null for the Cocktail's own price. The unit is in the name, since a number doesn't say it. */
  readonly nightPriceCents: number | null;
}

/**
 * How a Special night is kept in the `specialNights` collection: plain data that MongoDB can store, its menu embedded in
 * the Admin's order. Whether a night is on (#49) is not kept here: one pointer of its own names the night that is.
 */
export interface SpecialNightDocument {
  /** The Special night's own id: the domain makes it, so MongoDB doesn't need to. */
  readonly _id: string;
  readonly title: PlainLocalizedText;
  /** null when it has none. */
  readonly shortText: PlainLocalizedText | null;
  readonly menu: { readonly ownGroups: readonly OwnGroupDocument[]; readonly picks: readonly PickDocument[] };
  /**
   * Whether it shows the regular menu too, under its own (#59). A night stored before #59 has no such field: it reads
   * as false, showing only its own menu, as it did. No migration writes it in; the night's next save does.
   */
  readonly showsRegularMenu?: boolean;
  readonly banner: PhotoDocument;
}

export function toSpecialNightDocument(night: SpecialNight): SpecialNightDocument {
  return {
    _id: night.id,
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    menu: {
      ownGroups: night.ownGroups.map((group) => ({
        id: group.id,
        name: group.name.toPlain(),
        servingSize: group.servingSize?.toPlain() ?? null,
        items: group.items.map(toMenuItemDocument),
      })),
      picks: night.picks.map((pick) => ({ kind: pick.kind, id: pick.id, nightPriceCents: pick.nightPrice?.cents ?? null })),
    },
    showsRegularMenu: night.showsRegularMenu,
    banner: toPhotoDocument(night.banner),
  };
}

/** The way back goes through the domain's own factories (see `restoring`), and keeps every group's and item's id. */
export function toSpecialNight(document: SpecialNightDocument): SpecialNight {
  return restoring('specialNights', document._id, () =>
    SpecialNight.restore({
      id: document._id,
      details: {
        title: LocalizedText.of(document.title),
        shortText: document.shortText === null ? null : LocalizedText.of(document.shortText),
        showsRegularMenu: document.showsRegularMenu ?? false,
      },
      menu: { ownGroups: document.menu.ownGroups.map(toOwnGroup), picks: document.menu.picks.map(toPick) },
      banner: toPhoto(document.banner),
    }),
  );
}

function toOwnGroup(group: OwnGroupDocument): OwnGroup {
  return {
    id: group.id,
    name: LocalizedText.of(group.name),
    servingSize: group.servingSize === null ? null : LocalizedText.of(group.servingSize),
    items: group.items.map(toMenuItem),
  };
}

function toPick(pick: PickDocument): Pick {
  return {
    kind: parsePickKind(pick.kind),
    id: pick.id,
    nightPrice: pick.nightPriceCents === null ? null : Money.ofCents(pick.nightPriceCents),
  };
}
