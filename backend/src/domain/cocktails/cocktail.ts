import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { Money } from '../shared/money.ts';
import type { Position } from '../shared/position.ts';
import type { Slug } from '../shared/slug.ts';
import type { AccentColour } from './accent-colour.ts';
import type { BaseSpirit } from './base-spirit.ts';
import type { ImagePath } from './image-path.ts';
import type { Volume } from './volume.ts';

/** A Cocktail's name with nothing in it. */
export class BlankCocktailNameError extends DomainError {
  override readonly name = 'BlankCocktailNameError';

  constructor() {
    super('A cocktail needs a name.');
  }
}

/** Refuses a name with nothing in it, the same way for a new Cocktail and an edited one. */
const refuseBlankName = (name: string): void => {
  if (name.trim() === '') throw new BlankCocktailNameError();
};

/** What an Admin says about a Cocktail: everything but its identity. */
export interface CocktailDetails {
  readonly slug: Slug;
  /** The same in both languages: "Tarator", "Blue’s’our". */
  readonly name: string;
  /** The first line of its slide in the home page carousel: "Tarator is a cold cucumber soup." */
  readonly slogan: LocalizedText;
  /** The slide's second line, under the slogan: what is in the glass, in the bar's words. */
  readonly description: LocalizedText;
  readonly ingredients: LocalizedText;
  /** What the photo shows, for guests who can't see it. */
  readonly imageAlt: LocalizedText;
  readonly imagePath: ImagePath;
  readonly baseSpirit: BaseSpirit;
  readonly volume: Volume;
  readonly price: Money;
  readonly accentColour: AccentColour;
  /** Shown in the home page carousel. */
  readonly featured: boolean;
  /** Left off the public site, but kept, so a seasonal drink can come back. */
  readonly hidden: boolean;
  /** Where it stands among the Cocktails, on the menu and in the carousel alike. */
  readonly position: Position;
}

/** Everything a Cocktail is built from, passed in as one object: its id and its details. */
export interface CocktailState {
  readonly id: string;
  readonly details: CocktailDetails;
}

/**
 * One of the bar's signature cocktails, shown with its photo, ingredients, base spirit, volume, price and accent
 * colour. Any Cocktail can be featured, so each carries its own slogan and description for the carousel.
 *
 * Its own aggregate, like an Event: nothing inside it has an identity of its own, and its rules live in its parts
 * (each a value object), but for its name. Its base spirit and accent colour come from closed lists (the menu's
 * filter and the design's colours depend on them). No two Cocktails share a Slug: a rule about many Cocktails at
 * once, which no one Cocktail can answer, so it lives outside this class (refuseSlugHeldByAnother, which the service
 * asks).
 */
export class Cocktail {
  private readonly _id: string;
  private _slug: Slug;
  private _name: string;
  private _slogan: LocalizedText;
  private _description: LocalizedText;
  private _ingredients: LocalizedText;
  private _imageAlt: LocalizedText;
  private _imagePath: ImagePath;
  private _baseSpirit: BaseSpirit;
  private _volume: Volume;
  private _price: Money;
  private _accentColour: AccentColour;
  private _featured: boolean;
  private _hidden: boolean;
  private _position: Position;

  private constructor({ id, details }: CocktailState) {
    this._id = id;
    this._slug = details.slug;
    this._name = details.name;
    this._slogan = details.slogan;
    this._description = details.description;
    this._ingredients = details.ingredients;
    this._imageAlt = details.imageAlt;
    this._imagePath = details.imagePath;
    this._baseSpirit = details.baseSpirit;
    this._volume = details.volume;
    this._price = details.price;
    this._accentColour = details.accentColour;
    this._featured = details.featured;
    this._hidden = details.hidden;
    this._position = details.position;
  }

  /** A new Cocktail, with an id of its own. Refuses a blank name with BlankCocktailNameError. */
  static create(details: CocktailDetails): Cocktail {
    refuseBlankName(details.name);
    return new Cocktail({ id: crypto.randomUUID(), details });
  }

  /**
   * A Cocktail that already exists, as the repository loads it back, with the id it has. Refuses what `create`
   * refuses: a stored document can break a rule (edited by hand, or kept from before the rule), and it must not load
   * as a Cocktail that can't exist.
   */
  static restore(state: CocktailState): Cocktail {
    refuseBlankName(state.details.name);
    return new Cocktail(state);
  }

  get id(): string {
    return this._id;
  }

  get slug(): Slug {
    return this._slug;
  }

  get name(): string {
    return this._name;
  }

  get slogan(): LocalizedText {
    return this._slogan;
  }

  get description(): LocalizedText {
    return this._description;
  }

  get ingredients(): LocalizedText {
    return this._ingredients;
  }

  get imageAlt(): LocalizedText {
    return this._imageAlt;
  }

  get imagePath(): ImagePath {
    return this._imagePath;
  }

  get baseSpirit(): BaseSpirit {
    return this._baseSpirit;
  }

  get volume(): Volume {
    return this._volume;
  }

  get price(): Money {
    return this._price;
  }

  get accentColour(): AccentColour {
    return this._accentColour;
  }

  get featured(): boolean {
    return this._featured;
  }

  get hidden(): boolean {
    return this._hidden;
  }

  get position(): Position {
    return this._position;
  }

  /** Replaces everything an Admin says about it, refusing, and changing nothing, what `create` refuses. */
  edit(details: CocktailDetails): void {
    // Everything is checked before anything is assigned, so a refusal changes nothing.
    refuseBlankName(details.name);

    this._slug = details.slug;
    this._name = details.name;
    this._slogan = details.slogan;
    this._description = details.description;
    this._ingredients = details.ingredients;
    this._imageAlt = details.imageAlt;
    this._imagePath = details.imagePath;
    this._baseSpirit = details.baseSpirit;
    this._volume = details.volume;
    this._price = details.price;
    this._accentColour = details.accentColour;
    this._featured = details.featured;
    this._hidden = details.hidden;
    this._position = details.position;
  }
}
