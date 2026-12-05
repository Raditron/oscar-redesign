import type { LocalizedText } from '../shared/localized-text.ts';
import type { Position } from '../shared/position.ts';

/**
 * Which Base spirit a Cocktail is built on: the id of one on the Admin's list. The seven the bar started from keep the
 * keys every Cocktail stored before #58 names ('vodka', 'whiskey', …: see starting-list.ts); one an Admin adds gets a
 * random one, which the Admin never sees.
 */
export type BaseSpiritId = string;

/** What an Admin says about a Base spirit: everything but its identity. */
export interface BaseSpiritDetails {
  /** In both languages, as the menu's filter chip shows it: "Водка" / "Vodka". */
  readonly name: LocalizedText;
  /** Where its chip stands among the others. */
  readonly position: Position;
}

/** Everything a Base spirit is built from, passed in as one object: its id and its details. */
export interface BaseSpiritState {
  readonly id: BaseSpiritId;
  readonly details: BaseSpiritDetails;
}

/**
 * The spirit a Cocktail is built on, from a list the Admin keeps (#58): its name in both languages, which the menu's
 * filter chip shows, and its Position, the chips' order. Guests filter the cocktails by it.
 *
 * Its own aggregate, like an Event: nothing inside it has an identity of its own, and its name and position are value
 * objects that keep their own rules. A Cocktail names its base by id (BaseSpiritId), never holds it, so a rename shows
 * wherever the base is shown, at once. The rules about a Cocktail and its base at once (it is on the list; one a
 * Cocktail is on can't be deleted) are in cocktail-base-rules.ts, since no one aggregate can answer them.
 */
export class BaseSpirit {
  private readonly _id: BaseSpiritId;
  private _name: LocalizedText;
  private _position: Position;

  private constructor({ id, details }: BaseSpiritState) {
    this._id = id;
    this._name = details.name;
    this._position = details.position;
  }

  /** A new Base spirit, with an id of its own. */
  static create(details: BaseSpiritDetails): BaseSpirit {
    return new BaseSpirit({ id: crypto.randomUUID(), details });
  }

  /**
   * A Base spirit that already exists, with the id it has: as the repository loads it back, and the seven the bar
   * started from (starting-list.ts), whose ids stored Cocktails already name.
   */
  static restore(state: BaseSpiritState): BaseSpirit {
    return new BaseSpirit(state);
  }

  get id(): BaseSpiritId {
    return this._id;
  }

  get name(): LocalizedText {
    return this._name;
  }

  get position(): Position {
    return this._position;
  }

  /** Replaces everything an Admin says about it: a rename, a move in the list, or both. */
  edit(details: BaseSpiritDetails): void {
    this._name = details.name;
    this._position = details.position;
  }
}
