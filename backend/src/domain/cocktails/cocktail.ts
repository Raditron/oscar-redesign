import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { Money } from '../shared/money.ts';
import type { Position } from '../shared/position.ts';
import type { Slug } from '../shared/slug.ts';
import type { AccentColour } from './accent-colour.ts';
import type { BaseSpirit } from './base-spirit.ts';
import type { Photo } from './photo.ts';
import type { Volume } from './volume.ts';

/** A Cocktail's name with nothing in it. */
export class BlankCocktailNameError extends DomainError {
  override readonly name = 'BlankCocktailNameError';

  constructor() {
    super('A cocktail needs a name.');
  }
}

/**
 * A featured Cocktail without a photo: featuring one that has none, or taking the photo away from one that is
 * featured. The home page carousel shows each featured Cocktail by its photo, so it can't be shown without one.
 */
export class FeaturedWithoutPhotoError extends DomainError {
  override readonly name = 'FeaturedWithoutPhotoError';

  constructor(attempt: 'feature' | 'remove photo') {
    super(
      attempt === 'feature'
        ? 'A cocktail needs a photo to be in the home page carousel. Add its photo first, then feature it.'
        : 'This cocktail is in the home page carousel, which shows it by its photo. Take it off the carousel first.',
    );
  }
}

/** Something was asked of a Cocktail's photo (new alt text, or taking it away), and the Cocktail has none. */
export class NoPhotoError extends DomainError {
  override readonly name = 'NoPhotoError';

  constructor() {
    super('This cocktail has no photo.');
  }
}

/** Refuses a name with nothing in it, the same way for a new Cocktail and an edited one. */
const refuseBlankName = (name: string): void => {
  if (name.trim() === '') throw new BlankCocktailNameError();
};

/** Refuses a featured Cocktail without a photo, the same way for a new one, an edited one and one loaded back. */
const refuseFeaturedWithoutPhoto = (featured: boolean, photo: Photo | null): void => {
  if (featured && photo === null) throw new FeaturedWithoutPhotoError('feature');
};

/** What an Admin says about a Cocktail in its form: everything but its identity and its photo. */
export interface CocktailDetails {
  readonly slug: Slug;
  /** The same in both languages: "Tarator", "Blue’s’our". */
  readonly name: string;
  /** The first line of its slide in the home page carousel: "Tarator is a cold cucumber soup." */
  readonly slogan: LocalizedText;
  /** The slide's second line, under the slogan: what is in the glass, in the bar's words. */
  readonly description: LocalizedText;
  readonly ingredients: LocalizedText;
  readonly baseSpirit: BaseSpirit;
  readonly volume: Volume;
  readonly price: Money;
  readonly accentColour: AccentColour;
  /** Shown in the home page carousel. Only a Cocktail with a photo can be. */
  readonly featured: boolean;
  /** Left off the public site, but kept, so a seasonal drink can come back. */
  readonly hidden: boolean;
  /** Where it stands among the Cocktails, on the menu and in the carousel alike. */
  readonly position: Position;
}

/** Everything a Cocktail is built from, passed in as one object: its id, its details, and its photo or null. */
export interface CocktailState {
  readonly id: string;
  readonly details: CocktailDetails;
  readonly photo: Photo | null;
}

/**
 * One of the bar's signature cocktails, shown with its photo, ingredients, base spirit, volume, price and accent
 * colour. Any Cocktail can be featured, so each carries its own slogan and description for the carousel.
 *
 * Its own aggregate, like an Event: nothing inside it has an identity of its own, and most of its rules live in its
 * parts (each a value object). Its own rules: it has a name, and a featured one has a photo. Its base spirit and
 * accent colour come from closed lists (the menu's filter and the design's colours depend on them). No two Cocktails
 * share a Slug: a rule about many Cocktails at once, which no one Cocktail can answer, so it lives outside this class
 * (refuseSlugHeldByAnother, which the service asks).
 *
 * Its photo is optional and changes on its own, apart from the details: an Admin uploads it after the Cocktail
 * exists, so a new Cocktail never has one, and can't be featured until it does.
 */
export class Cocktail {
  private readonly _id: string;
  private _slug: Slug;
  private _name: string;
  private _slogan: LocalizedText;
  private _description: LocalizedText;
  private _ingredients: LocalizedText;
  private _baseSpirit: BaseSpirit;
  private _volume: Volume;
  private _price: Money;
  private _accentColour: AccentColour;
  private _featured: boolean;
  private _hidden: boolean;
  private _position: Position;
  private _photo: Photo | null;

  private constructor({ id, details, photo }: CocktailState) {
    this._id = id;
    this._slug = details.slug;
    this._name = details.name;
    this._slogan = details.slogan;
    this._description = details.description;
    this._ingredients = details.ingredients;
    this._baseSpirit = details.baseSpirit;
    this._volume = details.volume;
    this._price = details.price;
    this._accentColour = details.accentColour;
    this._featured = details.featured;
    this._hidden = details.hidden;
    this._position = details.position;
    this._photo = photo;
  }

  /**
   * A new Cocktail, with an id of its own and no photo yet. Refuses a blank name with BlankCocktailNameError, and
   * being featured with FeaturedWithoutPhotoError, since it has no photo.
   */
  static create(details: CocktailDetails): Cocktail {
    refuseBlankName(details.name);
    refuseFeaturedWithoutPhoto(details.featured, null);
    return new Cocktail({ id: crypto.randomUUID(), details, photo: null });
  }

  /**
   * A Cocktail that already exists, as the repository loads it back, with the id and photo it has. Refuses what
   * `create` and `edit` refuse: a stored document can break a rule (edited by hand, or kept from before the rule), and
   * it must not load as a Cocktail that can't exist.
   */
  static restore(state: CocktailState): Cocktail {
    refuseBlankName(state.details.name);
    refuseFeaturedWithoutPhoto(state.details.featured, state.photo);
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

  /** Its photo, or null when it has none. */
  get photo(): Photo | null {
    return this._photo;
  }

  /**
   * Replaces everything an Admin says about it in its form; its photo stays as it is. Refuses, and changes nothing,
   * a blank name (BlankCocktailNameError) and being featured without a photo (FeaturedWithoutPhotoError).
   */
  edit(details: CocktailDetails): void {
    // Everything is checked before anything is assigned, so a refusal changes nothing.
    refuseBlankName(details.name);
    refuseFeaturedWithoutPhoto(details.featured, this._photo);

    this._slug = details.slug;
    this._name = details.name;
    this._slogan = details.slogan;
    this._description = details.description;
    this._ingredients = details.ingredients;
    this._baseSpirit = details.baseSpirit;
    this._volume = details.volume;
    this._price = details.price;
    this._accentColour = details.accentColour;
    this._featured = details.featured;
    this._hidden = details.hidden;
    this._position = details.position;
  }

  /** Gives it this photo, in place of the one it had, if any. */
  setPhoto(photo: Photo): void {
    this._photo = photo;
  }

  /** Describes its photo with other words. Refuses with NoPhotoError when it has no photo. */
  changePhotoAlt(alt: LocalizedText): void {
    if (this._photo === null) throw new NoPhotoError();
    this._photo = this._photo.withAlt(alt);
  }

  /**
   * Takes its photo away, and the photo's alt text with it. Refuses with NoPhotoError when it has none, and with
   * FeaturedWithoutPhotoError while it is featured: it would be in the carousel with nothing to show.
   */
  removePhoto(): void {
    if (this._photo === null) throw new NoPhotoError();
    if (this._featured) throw new FeaturedWithoutPhotoError('remove photo');
    this._photo = null;
  }
}
