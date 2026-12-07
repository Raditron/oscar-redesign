import type { LocalizedText } from '../shared/localized-text.ts';
import type { Position } from '../shared/position.ts';
import type { Look } from './look.ts';
import type { SectionDescription } from './section-description.ts';
import type { SectionSlug } from './section-slug.ts';

/**
 * Which Section a Category is in: the id of one on the Admin's list. The three the bar started from keep the words
 * every Category stored before #60 names ('shots', 'sets', 'spirits': see starting-list.ts); one an Admin adds gets a
 * random one, which the Admin never sees.
 */
export type SectionId = string;

/** What an Admin says about a Section: everything but its identity. */
export interface SectionDetails {
  /** Its anchor on the menu page (`/mainmenu/#nuts`): never one of the page's own ids (SectionSlug). */
  readonly slug: SectionSlug;
  /** Its heading on the menu page, in both languages: «Ядки» / "Nuts". */
  readonly name: LocalizedText;
  /** The line under its heading, at most 300 characters in each language (SectionDescription); null for none. */
  readonly description: SectionDescription | null;
  readonly look: Look;
  /** Where it stands among the Sections, after the cocktails. */
  readonly position: Position;
}

/** Everything a Section is built from, passed in as one object: its id and its details. */
export interface SectionState {
  readonly id: SectionId;
  readonly details: SectionDetails;
}

/**
 * One part of the menu that holds Categories, from a list the Admin keeps (#60): its slug, its name and description in
 * both languages, its Look and its Position. The menu page draws each one under its name, after the cocktails, in the
 * Admin's order.
 *
 * Its own aggregate, like a Base spirit: nothing inside it has an identity of its own. A Category names its Section by
 * id (SectionId), never holds it, so a rename shows at once wherever the Section is shown. The rules about a Category
 * and its Section at once (it is on the list; one that holds a Category can't be deleted) are in
 * category-section-rules.ts, since no one aggregate can answer them.
 *
 * It has no checks of its own: its slug (not one of the page's own ids) and its description (at most 300 characters)
 * are value objects that check themselves as they are made, so a Section built from them can't break either rule.
 */
export class Section {
  private readonly _id: SectionId;
  private _slug: SectionSlug;
  private _name: LocalizedText;
  private _description: SectionDescription | null;
  private _look: Look;
  private _position: Position;

  private constructor({ id, details }: SectionState) {
    this._id = id;
    this._slug = details.slug;
    this._name = details.name;
    this._description = details.description;
    this._look = details.look;
    this._position = details.position;
  }

  /** A new Section, with an id of its own. */
  static create(details: SectionDetails): Section {
    return new Section({ id: crypto.randomUUID(), details });
  }

  /**
   * A Section that already exists, with the id it has: as the repository loads it back, and the three the bar started
   * from (starting-list.ts), whose ids stored Categories already name.
   */
  static restore(state: SectionState): Section {
    return new Section(state);
  }

  get id(): SectionId {
    return this._id;
  }

  get slug(): SectionSlug {
    return this._slug;
  }

  get name(): LocalizedText {
    return this._name;
  }

  get description(): SectionDescription | null {
    return this._description;
  }

  get look(): Look {
    return this._look;
  }

  get position(): Position {
    return this._position;
  }

  /** Replaces everything an Admin says about it: a rename, a new description, another look, a move, or all at once. */
  edit(details: SectionDetails): void {
    this._slug = details.slug;
    this._name = details.name;
    this._description = details.description;
    this._look = details.look;
    this._position = details.position;
  }
}
