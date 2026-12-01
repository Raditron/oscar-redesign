// A Special night's menu (#48): its Own groups, each with MenuItems of its own, and its Picks from the regular menu.
// The menu belongs to its night and is changed only through it (SpecialNight), so its rules hold for every change.
import { itemsKept, refuseRepeatedItems, type MenuItem, type MenuItemDetails } from '../categories/category.ts';
import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { Money } from '../shared/money.ts';
import { refuseRepeatedIds, RepeatedIdError } from '../shared/repeated-id-error.ts';

/** An Own group named by an id the night's menu doesn't have. */
export class UnknownOwnGroupError extends DomainError {
  override readonly name = 'UnknownOwnGroupError';
  /** Which group it is: its place in the groups given, counted from 0, so a client can point at it. */
  readonly group: number;

  constructor(id: string, group: number) {
    super(`This night's menu has no group ${id}. It may have been removed meanwhile: reload and try again.`);
    this.group = group;
  }
}

/** A MenuItem named by an id its Own group doesn't have (one of another group's, too). */
export class UnknownOwnItemError extends DomainError {
  override readonly name = 'UnknownOwnItemError';
  /** Which group it is in, and which item of it: their places in the lists given, counted from 0. */
  readonly group: number;
  readonly item: number;

  constructor(id: string, { group, item }: { readonly group: number; readonly item: number }) {
    super(`This group of the night's menu has no item ${id}. It may have been removed meanwhile: reload and try again.`);
    this.group = group;
    this.item = item;
  }
}

/** The same Own group listed twice. Its `index` is the place of the second listing in the groups given. */
export class DuplicateOwnGroupError extends RepeatedIdError {
  override readonly name = 'DuplicateOwnGroupError';

  constructor(id: string, index: number) {
    super(`Group ${id} is listed twice. Each group appears once on the night's menu.`, index);
  }
}

/** A Night price on a picked Category: a picked Category always shows its own prices. */
export class NightPriceOnCategoryError extends DomainError {
  override readonly name = 'NightPriceOnCategoryError';
  /** Which Pick it is: its place in the Picks given, counted from 0. */
  readonly pick: number;

  constructor(pick: number) {
    super('A picked category shows its own prices: only a picked cocktail can have a price for the night.');
    this.pick = pick;
  }
}

/** A Pick of a Cocktail or a Category the regular menu doesn't have: never there, or deleted meanwhile. */
export class UnknownPickError extends DomainError {
  override readonly name = 'UnknownPickError';
  /** Which Pick it is: its place in the Picks given, counted from 0. */
  readonly pick: number;

  constructor({ kind, id }: PickRef, pick: number) {
    super(`The regular menu has no ${kind} ${id}. It may have been deleted meanwhile: take it off the night's menu and save again.`);
    this.pick = pick;
  }
}

/**
 * The same Cocktail, or the same Category, picked twice. Its `index` is the place of the second listing in the Picks
 * given. A Pick is kept by what it names (its PickRef), so it is refused as any list kept by its ids refuses an id
 * listed twice.
 */
export class DuplicatePickError extends RepeatedIdError {
  override readonly name = 'DuplicatePickError';

  constructor({ kind, id }: PickRef, index: number) {
    super(`The ${kind} ${id} is picked twice. Each cocktail and each category appears once on the night's menu.`, index);
  }
}

/** What an Admin says about one Own group: like a Category's details, with its MenuItems in the Admin's order. */
export interface OwnGroupDetails {
  /** Which of the night's Own groups this is: its id, to keep it the same group, or null for a new one. */
  readonly id: string | null;
  readonly name: LocalizedText;
  /** The pour its prices refer to ("50 ml"), as a Category's; null when there is none. */
  readonly servingSize: LocalizedText | null;
  /** Its MenuItems, each with its id to keep it or null for a new one, as a Category's are given. */
  readonly items: readonly MenuItemDetails[];
}

/** One Own group, as anyone outside the night sees it: read-only. */
export interface OwnGroup {
  /** Which group it is, the same for as long as it is on its night's menu. */
  readonly id: string;
  readonly name: LocalizedText;
  readonly servingSize: LocalizedText | null;
  /** Every one of its MenuItems, hidden ones included, in the Admin's order. */
  readonly items: readonly MenuItem[];
}

/** What a Pick can be of: a Cocktail, or a whole Category. */
export const PICK_KINDS = ['cocktail', 'category'] as const;
export type PickKind = (typeof PICK_KINDS)[number];

/** Text that names no kind of Pick. */
export class UnknownPickKindError extends DomainError {
  override readonly name = 'UnknownPickKindError';

  constructor(text: string) {
    super(`A pick is of a ${PICK_KINDS.join(' or a ')}, not "${text}".`);
  }
}

/**
 * The kind of Pick `text` names; refuses any other text with UnknownPickKindError. The type already holds the code to
 * the two; this is for text from outside it, a request or a stored document.
 */
export function parsePickKind(text: string): PickKind {
  const kind = PICK_KINDS.find((candidate) => candidate === text);
  if (kind === undefined) throw new UnknownPickKindError(text);
  return kind;
}

/**
 * Which Cocktail or Category of the regular menu a Pick is of: its kind and its id, the two that name it there. A
 * night picks each one once, so it names the Pick on the night too (to drop it, to refuse it twice).
 */
export interface PickRef {
  readonly kind: PickKind;
  readonly id: string;
}

/**
 * A Cocktail or a whole Category of the regular menu, picked by its id for the night's menu, where it shows as it is
 * there, live. A picked Cocktail may carry a Night price, which guests see in place of its own; a picked Category never
 * does.
 */
export interface Pick extends PickRef {
  /** A picked Cocktail's price on the night, or null for its own price. Always null for a picked Category. */
  readonly nightPrice: Money | null;
}

/** What an Admin says about a night's menu: its Own groups and its Picks, each in the Admin's order. */
export interface SpecialNightMenuDetails {
  readonly ownGroups: readonly OwnGroupDetails[];
  readonly picks: readonly Pick[];
}

/** A night's menu as it is kept: every Own group and MenuItem with its id. */
export interface SpecialNightMenu {
  readonly ownGroups: readonly OwnGroup[];
  readonly picks: readonly Pick[];
}

/** A menu with nothing on it: what a new night's menu is kept from (menuKept). */
export const NO_MENU: SpecialNightMenu = { ownGroups: [], picks: [] };

/**
 * Refuses, with DuplicateOwnGroupError, an id given to two Own groups: each appears once on its night's menu. A null id
 * is a new group, never the same as another. Exported so a request schema can ask it.
 */
export function refuseRepeatedGroups(ids: readonly (string | null)[]): void {
  refuseRepeatedIds({ ids, repeated: (id, index) => new DuplicateOwnGroupError(id, index) });
}

/**
 * Refuses Picks a menu can't have: a Night price on a picked Category (NightPriceOnCategoryError), and the same Cocktail
 * or Category picked twice (DuplicatePickError), each saying which Pick. Exported so a request schema can ask it, and
 * the rules are written once.
 */
export function refuseBrokenPicks(picks: readonly Pick[]): void {
  picks.forEach((pick, index) => {
    if (pick.kind === 'category' && pick.nightPrice !== null) throw new NightPriceOnCategoryError(index);
  });
  // A Cocktail and a Category may share an id, so a Pick is named by both its kind and its id.
  const ids = picks.map(({ kind, id }) => `${kind}:${id}`);
  refuseRepeatedIds({ ids, repeated: (_named, index) => new DuplicatePickError(picks[index]!, index) });
}

/**
 * The regular menu as it is now, every Cocktail and Category, hidden ones included: by their ids, all a rule about the
 * night and the regular menu at once asks (refuseUnknownPicks here; what may be On, special-night-on.ts). The service
 * hands it in.
 */
export interface RegularMenuIds {
  readonly cocktails: readonly { readonly id: string }[];
  readonly categories: readonly { readonly id: string }[];
}

/** Whether the regular menu has what a Pick is of (hidden there or not), asked of one Pick after another. */
export function onTheRegularMenu({ cocktails, categories }: RegularMenuIds): (pick: PickRef) => boolean {
  const ids = { cocktail: new Set(cocktails.map((c) => c.id)), category: new Set(categories.map((c) => c.id)) };
  return (pick) => ids[pick.kind].has(pick.id);
}

/**
 * Refuses, with UnknownPickError, a Pick of a Cocktail or a Category the regular menu doesn't have: a night never
 * points at something gone.
 */
export function refuseUnknownPicks({ picks, ...regular }: { readonly picks: readonly Pick[] } & RegularMenuIds): void {
  const there = onTheRegularMenu(regular);
  picks.forEach((pick, index) => {
    if (!there(pick)) throw new UnknownPickError(pick, index);
  });
}

/**
 * Refuses a menu as it is kept that breaks a rule: a group listed twice (DuplicateOwnGroupError), an item listed twice in
 * its group (DuplicateMenuItemError), and Picks it can't have (refuseBrokenPicks). What a night loaded back is held to.
 */
export function refuseBrokenMenu({ ownGroups, picks }: SpecialNightMenu): void {
  refuseRepeatedGroups(ownGroups.map((group) => group.id));
  for (const group of ownGroups) refuseRepeatedItems(group.items.map((item) => item.id));
  refuseBrokenPicks(picks);
}

/**
 * The menu kept once the Admin's is put in place of `current` (a new night's from NO_MENU), by the rule a Category
 * keeps its MenuItems by (itemsKept): each Own group, and each of its MenuItems, given with its id stays that one, one
 * with a null id is new, with an id of its own, and one left out is gone; all in the order given.
 * Refuses an id given twice (DuplicateOwnGroupError; DuplicateMenuItemError within a group), an id `current` doesn't
 * have in that place (UnknownOwnGroupError; UnknownOwnItemError, for an item of another group too), and Picks it can't
 * have (refuseBrokenPicks). It changes nothing: the night keeps what comes back, so a refusal leaves it as it was.
 */
export function menuKept({ current, given }: { readonly current: SpecialNightMenu; readonly given: SpecialNightMenuDetails }): SpecialNightMenu {
  refuseRepeatedGroups(given.ownGroups.map((group) => group.id));
  refuseBrokenPicks(given.picks);
  const groups = new Map(current.ownGroups.map((group) => [group.id, group]));
  const ownGroups = given.ownGroups.map((group, index): OwnGroup => {
    const before = group.id === null ? undefined : groups.get(group.id);
    if (group.id !== null && before === undefined) throw new UnknownOwnGroupError(group.id, index);
    const unknown = (id: string, item: number) => new UnknownOwnItemError(id, { group: index, item });
    return {
      id: before?.id ?? crypto.randomUUID(),
      name: group.name,
      servingSize: group.servingSize,
      items: itemsKept({ current: before?.items ?? [], given: group.items, unknown }),
    };
  });
  return { ownGroups, picks: given.picks };
}
