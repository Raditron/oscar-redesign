import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { Money } from '../shared/money.ts';
import type { Position } from '../shared/position.ts';
import { refuseRepeatedIds, RepeatedIdError } from '../shared/repeated-id-error.ts';
import type { Slug } from '../shared/slug.ts';
import type { SectionId } from '../sections/section.ts';

/** An item named by an id the Category doesn't have. */
export class UnknownMenuItemError extends DomainError {
  override readonly name = 'UnknownMenuItemError';
  /** Which item it is: its place in the list given, counted from 0, so a client can point at it. */
  readonly index: number;

  constructor(id: string, index: number) {
    super(`This category has no item ${id}. It may have been deleted meanwhile: reload and try again.`);
    this.index = index;
  }
}

/**
 * The same MenuItem listed twice in its list: a Category's, or a Special night's Own group's. Its `index` is the place
 * of the second listing.
 */
export class DuplicateMenuItemError extends RepeatedIdError {
  override readonly name = 'DuplicateMenuItemError';

  constructor(id: string, index: number) {
    super(`Item ${id} is listed twice. Each item appears once in its list.`, index);
  }
}

/**
 * Refuses, with DuplicateMenuItemError, an id given to two MenuItems of one list (a Category's, an Own group's): each
 * appears once in it. A null id is a new item, never the same as another. Exported so a request schema can ask it.
 */
export function refuseRepeatedItems(ids: readonly (string | null)[]): void {
  refuseRepeatedIds({ ids, repeated: (id, index) => new DuplicateMenuItemError(id, index) });
}

/** What an Admin says about one MenuItem. */
export interface MenuItemDetails {
  /**
   * Which of the Category's MenuItems this is: its id, to keep it the same item, or null for a new one. A new
   * Category has no items yet, so every id given to Category.create is null.
   */
  readonly id: string | null;
  readonly name: LocalizedText;
  /** Ingredients or a remark, e.g. "Kahlúa, Baileys, Cointreau"; null for none. */
  readonly note: LocalizedText | null;
  /** Null while the price is unconfirmed: guests see "—", never a guess. A price of 0 € is a price. */
  readonly price: Money | null;
  /** Left off the public site, but kept, so it can come back in one click. */
  readonly hidden: boolean;
}

/** What an Admin says about a Category: everything but its identity, its MenuItems in the bar's order included. */
export interface CategoryDetails {
  readonly slug: Slug;
  /** The id of the Section it is in, one on the Admin's list (category-section-rules.ts). */
  readonly section: SectionId;
  readonly name: LocalizedText;
  /**
   * The pour the prices refer to, written the way the bar writes it in each language ("0,5 l" / "0.5 l"); null when
   * there is none. A LocalizedText, so a blank one is refused before it gets here.
   */
  readonly servingSize: LocalizedText | null;
  /** Where it stands among the Categories of its Section. */
  readonly position: Position;
  /** In the order guests see them. */
  readonly items: readonly MenuItemDetails[];
}

/**
 * One line of a Category, or of a Special night's Own group, as anyone outside it sees it: read-only. It exists only
 * inside the Category (or Own group) that holds it, which creates, changes, orders and removes its items, so its rules
 * hold for every change.
 */
export interface MenuItem {
  /** Which item it is, the same for as long as it is in its Category (or Own group). */
  readonly id: string;
  readonly name: LocalizedText;
  readonly note: LocalizedText | null;
  /** Null while unconfirmed. */
  readonly price: Money | null;
  readonly hidden: boolean;
}

/** A MenuItem with the given id, and what the Admin said about it. */
const menuItem = (id: string, details: MenuItemDetails): MenuItem => ({
  id,
  name: details.name,
  note: details.note,
  price: details.price,
  hidden: details.hidden,
});

/**
 * The MenuItems a list holds once an Admin's list is put in its place: an item given with its id stays that item, an
 * item with a null id is new, with an id of its own, and an item left out is gone; in the order given. Refuses an id
 * given twice (DuplicateMenuItemError) and, with the refusal `unknown` makes, an id `current` doesn't have. It changes
 * nothing: the caller keeps what comes back. The rule a Category keeps its items by, exported so that a Special night's
 * Own groups keep theirs by it too.
 */
export function itemsKept({ current, given, unknown }: {
  readonly current: readonly MenuItem[];
  readonly given: readonly MenuItemDetails[];
  /** The refusal of an id `current` doesn't have, given at `index` in `given`. */
  readonly unknown: (id: string, index: number) => DomainError;
}): MenuItem[] {
  refuseRepeatedItems(given.map((item) => item.id));
  const ids = new Set(current.map((item) => item.id));
  return given.map((item, index) => {
    if (item.id === null) return menuItem(crypto.randomUUID(), item);
    if (!ids.has(item.id)) throw unknown(item.id, index);
    return menuItem(item.id, item);
  });
}

/**
 * What guests see of a list of MenuItems: those that aren't hidden, in the bar's order. A Category's rule, exported so
 * that a Special night's Own groups show theirs by it too.
 */
export function itemsShownToGuests(items: readonly MenuItem[]): readonly MenuItem[] {
  return items.filter((item) => !item.hidden);
}

/** How a Category refuses an item id it doesn't have. */
const unknownToTheCategory = (id: string, index: number): DomainError => new UnknownMenuItemError(id, index);

/** Everything a Category is built from, passed in as one object: its id, its details (without items) and its items. */
export interface CategoryState {
  readonly id: string;
  readonly details: Omit<CategoryDetails, 'items'>;
  readonly items: readonly MenuItem[];
}

/**
 * A named group of MenuItems within one Section of the menu (one on the list the Admin keeps, #60), in the bar's
 * chosen order, with an optional serving size. It names its Section by id and never holds it: a Section renamed or
 * moved shows at once wherever the Category is shown.
 *
 * The aggregate boundary: a Category and its MenuItems are one aggregate, and the Category is its root. A MenuItem
 * has an identity of its own (an Admin edits "the Jura 10", not "the third line"), but it is reached only through
 * its Category, and changed only by an edit of the whole Category. So the item order is the list's order, and a
 * rule about the items, such as "each appears once", holds for every save.
 *
 * Unlike an Event, its way back from the database (`restore`) also keeps every item's id.
 */
export class Category {
  private readonly _id: string;
  private _slug: Slug;
  private _section: SectionId;
  private _name: LocalizedText;
  private _servingSize: LocalizedText | null;
  private _position: Position;
  private _items: readonly MenuItem[];

  private constructor({ id, details, items }: CategoryState) {
    this._id = id;
    this._slug = details.slug;
    this._section = details.section;
    this._name = details.name;
    this._servingSize = details.servingSize;
    this._position = details.position;
    this._items = items;
  }

  /**
   * A new Category, with an id of its own, and an id of their own for each of its MenuItems (itemsKept, from none).
   * Refuses an item with an id, since a new Category has no items to name: the same id given twice with
   * DuplicateMenuItemError, any other with UnknownMenuItemError.
   */
  static create(details: CategoryDetails): Category {
    const items = itemsKept({ current: [], given: details.items, unknown: unknownToTheCategory });
    return new Category({ id: crypto.randomUUID(), details, items });
  }

  /**
   * A Category that already exists, as the repository loads it back: with the id it has and the ids its MenuItems
   * have, which stay the same across loads. Refuses an id given to two items (DuplicateMenuItemError): a stored
   * document can break a rule (edited by hand, or kept from before the rule), and it must not load as a Category that
   * can't exist.
   */
  static restore(state: CategoryState): Category {
    refuseRepeatedItems(state.items.map((item) => item.id));
    return new Category(state);
  }

  get id(): string {
    return this._id;
  }

  get slug(): Slug {
    return this._slug;
  }

  get section(): SectionId {
    return this._section;
  }

  get name(): LocalizedText {
    return this._name;
  }

  get servingSize(): LocalizedText | null {
    return this._servingSize;
  }

  get position(): Position {
    return this._position;
  }

  /** Every MenuItem, hidden ones included, in the bar's order. */
  get items(): readonly MenuItem[] {
    return this._items;
  }

  /** What guests see: the MenuItems that aren't hidden, in the bar's order. */
  itemsShownToGuests(): readonly MenuItem[] {
    return itemsShownToGuests(this.items);
  }

  /**
   * Replaces everything an Admin says about the Category, its items included: an item given with its id stays that
   * item, an item with a null id is new, and an item left out is removed. The items come in the order given.
   * Refuses, changing nothing, an id the Category doesn't have (UnknownMenuItemError) and an id given twice
   * (DuplicateMenuItemError).
   */
  edit(details: CategoryDetails): void {
    // Everything is checked and built before anything is assigned, so a refusal changes nothing.
    const items = itemsKept({ current: this._items, given: details.items, unknown: unknownToTheCategory });

    this._slug = details.slug;
    this._section = details.section;
    this._name = details.name;
    this._servingSize = details.servingSize;
    this._position = details.position;
    this._items = items;
  }
}
