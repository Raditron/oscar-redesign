import { DomainError } from '../shared/domain-error.ts';
import { LocalizedText } from '../shared/localized-text.ts';
import type { Photo } from '../shared/photo.ts';
import {
  menuKept,
  NO_MENU,
  refuseBrokenMenu,
  type SpecialNightMenu,
  type SpecialNightMenuDetails,
  type OwnGroup,
  type Pick,
  type PickRef,
} from './special-night-menu.ts';

/**
 * A Special night without its Banner: a new one, an edited one or one loaded back that comes without, or one whose
 * Banner would be taken away. The menu page shows the night by its Banner, so it always has one.
 */
export class BannerRequiredError extends DomainError {
  override readonly name = 'BannerRequiredError';

  constructor() {
    super('A special night always has its banner: send one with it. It can be replaced by another, never taken away.');
  }
}

/** What an Admin says about a Special night in its form: everything but its identity and its Banner. */
export interface SpecialNightDetails {
  /** "Хелоуин" / "Halloween": the night's name, the page's main heading while it is on. */
  readonly title: LocalizedText;
  /** A line or two under the title, e.g. "DJ from 22:00, dress code black"; null for none. */
  readonly shortText: LocalizedText | null;
  /** Its menu (#48): its Own groups and its Picks, as the Admin gives them. Both may be empty: a draft. */
  readonly menu: SpecialNightMenuDetails;
  /**
   * Whether guests see the regular menu too, under the night's own (#59): its switch «Покажи и редовното меню». Off
   * unless the Admin ticks it.
   */
  readonly showsRegularMenu: boolean;
}

/**
 * Everything a Special night is built from, passed in as one object: its id, its details (but its menu), its menu as it
 * is kept, every Own group and MenuItem with its id, and its Banner.
 */
export interface SpecialNightState {
  readonly id: string;
  readonly details: Omit<SpecialNightDetails, 'menu'>;
  readonly menu: SpecialNightMenu;
  /** Always there: a Special night is never without its Banner. */
  readonly banner: Photo;
}

/** A new Special night, as an Admin adds it: its details, its menu among them, and its Banner. */
export interface NewSpecialNight {
  readonly details: SpecialNightDetails;
  readonly banner: Photo;
}

/**
 * One Save of a Special night's form: its details, and the Banner it is to have, a new one or its own (described anew,
 * perhaps). There is no way to give it none.
 */
export type SpecialNightEdit = NewSpecialNight;

/**
 * Refuses a Special night without its Banner (BannerRequiredError), the same way for a new one, an edited one and one
 * loaded back. Its type already says it has one; this holds a caller to that when the caller's own type doesn't
 * (JavaScript, or a value cast on the way).
 */
function refuseWithoutBanner(banner: Photo | null | undefined): void {
  if (banner === undefined || banner === null) throw new BannerRequiredError();
}

/**
 * A themed night the bar runs, such as Halloween, New Year's Eve or a guest bartender: a title, an optional short text,
 * a Banner and a menu of its own. An Admin makes as many as they like, and keeps them until they are deleted, to switch
 * them on again another time. It is not an Event: an Event is a date on the home page's gig list.
 *
 * Its own aggregate. Its title and short text are LocalizedTexts, so neither can be blank in one language. Its Banner
 * is a Photo, a file the backend keeps, held apart from the details as a Cocktail's photo is. A Special night always
 * has one: its type says so, and refuseWithoutBanner holds a caller to it when the caller's type doesn't. It can be
 * replaced, never taken away.
 *
 * Its menu is inside it (special-night-menu.ts): Own groups, whose MenuItems have identities of their own, as a
 * Category's do, reached only through the night and changed only by an edit of the whole night; and Picks, which name a
 * Cocktail or a Category of the regular menu by its id, never hold a copy of it. Its switch `showsRegularMenu` (#59)
 * shows the regular menu too, under its own, live and never copied (guest-menu.ts).
 *
 * Whether a night is on (#49) is not kept here: one pointer, apart from every night, names the one that is, so that
 * switching from one night to another is a single write. What may be on, a night with a menu to show (a line on its
 * own, or the regular menu under it), is special-night-on.ts's rule, since a line picked from the regular menu counts
 * only while the regular menu has it.
 */
export class SpecialNight {
  private readonly _id: string;
  private _title: LocalizedText;
  private _shortText: LocalizedText | null;
  private _ownGroups: readonly OwnGroup[];
  private _picks: readonly Pick[];
  private _showsRegularMenu: boolean;
  private _banner: Photo;

  private constructor({ id, details, menu, banner }: SpecialNightState) {
    this._id = id;
    this._title = details.title;
    this._shortText = details.shortText;
    this._ownGroups = menu.ownGroups;
    this._picks = menu.picks;
    this._showsRegularMenu = details.showsRegularMenu;
    this._banner = banner;
  }

  /**
   * A new Special night, with an id of its own, and its menu kept from none (menuKept), so each Own group and MenuItem
   * gets an id of its own. Refuses one without its Banner with BannerRequiredError, and what the menu can't have.
   */
  static create({ details: { menu, ...details }, banner }: NewSpecialNight): SpecialNight {
    refuseWithoutBanner(banner);
    return new SpecialNight({ id: crypto.randomUUID(), details, menu: menuKept({ current: NO_MENU, given: menu }), banner });
  }

  /**
   * A Special night that already exists, as the repository loads it back, with the id and Banner it has, and the ids its
   * Own groups and their MenuItems have. Its parts (LocalizedTexts, Money, a Photo) are made through their own factories
   * on the way, so a stored document that breaks one of their rules is refused before it gets here; one without its
   * Banner, or with a menu that breaks a rule (refuseBrokenMenu), is refused here, as `create` refuses it.
   */
  static restore(state: SpecialNightState): SpecialNight {
    refuseWithoutBanner(state.banner);
    refuseBrokenMenu(state.menu);
    return new SpecialNight(state);
  }

  get id(): string {
    return this._id;
  }

  get title(): LocalizedText {
    return this._title;
  }

  /** null when it has none. */
  get shortText(): LocalizedText | null {
    return this._shortText;
  }

  /** Its Own groups, in the Admin's order, each with every one of its MenuItems, hidden ones included. */
  get ownGroups(): readonly OwnGroup[] {
    return this._ownGroups;
  }

  /** Its Picks, in the Admin's order. */
  get picks(): readonly Pick[] {
    return this._picks;
  }

  /** Whether guests see the regular menu too, under its own (#59). */
  get showsRegularMenu(): boolean {
    return this._showsRegularMenu;
  }

  get banner(): Photo {
    return this._banner;
  }

  /**
   * Replaces everything an Admin says about it in its form, its menu included, and its Banner with the one given. Its
   * Own groups and their MenuItems are kept by their ids (menuKept). Refuses, and then changes nothing, no Banner
   * (BannerRequiredError) and what the menu can't have (see menuKept).
   */
  edit({ details, banner }: SpecialNightEdit): void {
    // Everything is checked and built before anything is assigned, so a refusal changes nothing.
    refuseWithoutBanner(banner);
    const menu = menuKept({ current: { ownGroups: this._ownGroups, picks: this._picks }, given: details.menu });

    this._title = details.title;
    this._shortText = details.shortText;
    this._ownGroups = menu.ownGroups;
    this._picks = menu.picks;
    this._showsRegularMenu = details.showsRegularMenu;
    this._banner = banner;
  }

  /**
   * Takes the Cocktail or the Category off its menu, as when it is deleted from the regular menu: a night never points
   * at something gone. Returns whether it had picked it.
   */
  dropPick({ kind, id }: PickRef): boolean {
    const picks = this._picks.filter((pick) => pick.kind !== kind || pick.id !== id);
    const dropped = picks.length < this._picks.length;
    this._picks = picks;
    return dropped;
  }

  /**
   * A new Special night made from this one, with an id of its own: its title marked as the copy ("Хелоуин (копие)" /
   * "Halloween (copy)"), the same short text, the same menu (its Own groups and their MenuItems, under the same ids, which
   * name them within their night; its Picks, with their Night prices), whether it shows the regular menu too (#59), and
   * the `banner` given, which is meant to be a copy of this one's in a file of its own, so that deleting either night
   * never takes the other's Banner with it.
   */
  duplicate({ banner }: { readonly banner: Photo }): SpecialNight {
    refuseWithoutBanner(banner);
    const title = LocalizedText.of({ bg: `${this._title.bg} (копие)`, en: `${this._title.en} (copy)` });
    const menu = { ownGroups: this._ownGroups, picks: this._picks };
    const details = { title, shortText: this._shortText, showsRegularMenu: this._showsRegularMenu };
    return new SpecialNight({ id: crypto.randomUUID(), details, menu, banner });
  }

  /** Would take its Banner away, and so is always refused with BannerRequiredError and never returns. */
  removeBanner(): never {
    throw new BannerRequiredError();
  }
}
