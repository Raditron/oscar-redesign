import type { BaseSpiritId } from '../base-spirits/base-spirit.ts';
import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { Money } from '../shared/money.ts';
import type { Photo } from '../shared/photo.ts';
import type { Position } from '../shared/position.ts';
import type { Slug } from '../shared/slug.ts';
import type { AccentColour } from './accent-colour.ts';
import type { Volume } from './volume.ts';

/** A Cocktail's name with nothing in it. */
export class BlankCocktailNameError extends DomainError {
  override readonly name = 'BlankCocktailNameError';

  constructor() {
    super('A cocktail needs a name.');
  }
}

/**
 * A Cocktail whose base spirit names none: blank. Which base spirits there are is the Admin's list (#58), another
 * aggregate, so whether the one it names is on it is asked by the service (refuseUnknownBaseSpirit), not here.
 */
export class BlankBaseSpiritError extends DomainError {
  override readonly name = 'BlankBaseSpiritError';

  constructor() {
    super('A cocktail is built on a base spirit: pick one on the list.');
  }
}

/**
 * A Signature cocktail without a photo: a new one that comes without, a Classic made Signature without one, or one
 * whose photo would be taken away. Its menu card and its slide in the home page carousel show it by its photo.
 */
export class SignatureWithoutPhotoError extends DomainError {
  override readonly name = 'SignatureWithoutPhotoError';

  constructor() {
    super('A signature cocktail always has a photo: send one with it. Its photo can be replaced by another, never taken away.');
  }
}

/** A Signature cocktail without its slogan, its description or its accent colour, which its card and its slide show. */
export class IncompleteSignatureError extends DomainError {
  override readonly name = 'IncompleteSignatureError';

  constructor() {
    super('A signature cocktail needs its slogan, its description and its accent colour.');
  }
}

/** A Classic cocktail given a photo: it is one row of the menu's classics list, which shows none. */
export class ClassicWithPhotoError extends DomainError {
  override readonly name = 'ClassicWithPhotoError';

  constructor() {
    super('A classic cocktail has no photo. Make it a signature cocktail to give it one.');
  }
}

/** A Classic cocktail that is featured: the home page carousel shows Signature cocktails only. */
export class ClassicFeaturedError extends DomainError {
  override readonly name = 'ClassicFeaturedError';

  constructor() {
    super('Only a signature cocktail can be in the home page carousel.');
  }
}

/** Something was asked of a Cocktail's photo (new alt text, or taking it away), and the Cocktail has none. */
export class NoPhotoError extends DomainError {
  override readonly name = 'NoPhotoError';

  constructor() {
    super('This cocktail has no photo.');
  }
}

/** What an Admin says about a Cocktail in its form: everything but its identity and its photo. */
export interface CocktailDetails {
  readonly slug: Slug;
  /** The same in both languages: "Tarator", "Blue’s’our". */
  readonly name: string;
  /**
   * A Signature cocktail (true): Oscar's own, a photo card on the menu, and the one kind the home page carousel shows.
   * A Classic cocktail (false): every bar's, one row of the menu's classics list, with no photo.
   */
  readonly signature: boolean;
  /** The first line of its slide in the home page carousel: "Tarator is a cold cucumber soup." A Classic needs none. */
  readonly slogan: LocalizedText | null;
  /** The slide's second line, under the slogan: what is in the glass, in the bar's words. A Classic needs none. */
  readonly description: LocalizedText | null;
  readonly ingredients: LocalizedText;
  /** The id of the Base spirit it is built on, one on the Admin's list (#58), by which guests filter the menu. */
  readonly baseSpirit: BaseSpiritId;
  readonly volume: Volume;
  readonly price: Money;
  /** The drink colour its card and its slide are lit in. A Classic, shown as a row, needs none. */
  readonly accentColour: AccentColour | null;
  /** Shown in the home page carousel. Only a Signature cocktail can be. */
  readonly featured: boolean;
  /** Left off the public site, but kept, so a seasonal drink can come back. */
  readonly hidden: boolean;
  /**
   * Where it stands among the Cocktails of its kind: a Signature cocktail among the Signature ones (on the menu and in
   * the carousel alike), a Classic among the Classic ones.
   */
  readonly position: Position;
}

/** Everything a Cocktail is built from, passed in as one object: its id, its details, and its photo or null. */
export interface CocktailState {
  readonly id: string;
  readonly details: CocktailDetails;
  readonly photo: Photo | null;
}

/** A new Cocktail, as an Admin adds it: its details, and its photo (a Signature cocktail's) or null (a Classic's). */
export type NewCocktail = Omit<CocktailState, 'id'>;

/** One Save of a Cocktail's form: its details, and a new photo when one comes with them. */
export interface CocktailEdit {
  readonly details: CocktailDetails;
  /**
   * A photo in place of the one it has. Left out, a Signature cocktail keeps its own, and a Classic has none: one made
   * Classic lets its photo go.
   */
  readonly photo?: Photo;
}

/**
 * Refuses a Cocktail that would break one of its rules, the same way for a new one, an edited one and one loaded back:
 * a blank name or base spirit; a Signature cocktail without its slogan, description, accent colour or photo; a Classic
 * with a photo, or featured.
 */
function refuseBrokenRules({ details, photo }: NewCocktail): void {
  if (details.name.trim() === '') throw new BlankCocktailNameError();
  if (details.baseSpirit.trim() === '') throw new BlankBaseSpiritError();
  if (details.signature) {
    if (details.slogan === null || details.description === null || details.accentColour === null) throw new IncompleteSignatureError();
    if (photo === null) throw new SignatureWithoutPhotoError();
  } else {
    if (photo !== null) throw new ClassicWithPhotoError();
    if (details.featured) throw new ClassicFeaturedError();
  }
}

/**
 * One of the bar's cocktails, of one of two kinds. A Signature cocktail is Oscar's own: shown with its photo,
 * ingredients, base spirit, volume, price and accent colour, and able to be featured, so it carries its own slogan and
 * description for the carousel. A Classic cocktail is one every bar has: one row of the menu's classics list, with its
 * name, volume, ingredients and price.
 *
 * Its own aggregate, like an Event: nothing inside it has an identity of its own, and most of its rules live in its
 * parts (each a value object). Its own rules are about its kind (refuseBrokenRules): a Signature cocktail has its photo,
 * slogan, description and accent colour; a Classic has no photo and is never featured. Its accent colour comes from a
 * closed list (the design's colours depend on it); its base spirit names one on the list the Admin keeps (#58). No two
 * Cocktails share a Slug, and a Cocktail's base is on that list: rules about more than one aggregate, which no one
 * Cocktail can answer, so they live outside this class (refuseSlugHeldByAnother, refuseUnknownBaseSpirit, which the
 * service asks).
 *
 * Its photo is kept apart from the details, since it is a file, but a Signature cocktail is never without one: a new
 * one comes with it, an edit that makes a Classic Signature brings one, and it can be replaced, never taken away.
 */
export class Cocktail {
  private readonly _id: string;
  private _slug: Slug;
  private _name: string;
  private _signature: boolean;
  private _slogan: LocalizedText | null;
  private _description: LocalizedText | null;
  private _ingredients: LocalizedText;
  private _baseSpirit: BaseSpiritId;
  private _volume: Volume;
  private _price: Money;
  private _accentColour: AccentColour | null;
  private _featured: boolean;
  private _hidden: boolean;
  private _position: Position;
  private _photo: Photo | null;

  private constructor({ id, details, photo }: CocktailState) {
    this._id = id;
    this._slug = details.slug;
    this._name = details.name;
    this._signature = details.signature;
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
   * A new Cocktail, with an id of its own: a Signature cocktail with its photo, or a Classic with none. Refuses what
   * breaks its rules: a blank name (BlankCocktailNameError); a Signature cocktail without its slogan, description or
   * accent colour (IncompleteSignatureError), or without a photo (SignatureWithoutPhotoError); a Classic with a photo
   * (ClassicWithPhotoError), or featured (ClassicFeaturedError).
   */
  static create(cocktail: NewCocktail): Cocktail {
    refuseBrokenRules(cocktail);
    return new Cocktail({ id: crypto.randomUUID(), ...cocktail });
  }

  /**
   * A Cocktail that already exists, as the repository loads it back, with the id and photo it has. Refuses what
   * `create` and `edit` refuse: a stored document can break a rule (edited by hand, or kept from before the rule), and
   * it must not load as a Cocktail that can't exist.
   */
  static restore(state: CocktailState): Cocktail {
    refuseBrokenRules(state);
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

  /** A Signature cocktail (true), or a Classic (false). */
  get signature(): boolean {
    return this._signature;
  }

  /** null for a Classic, which needs none. */
  get slogan(): LocalizedText | null {
    return this._slogan;
  }

  /** null for a Classic, which needs none. */
  get description(): LocalizedText | null {
    return this._description;
  }

  get ingredients(): LocalizedText {
    return this._ingredients;
  }

  get baseSpirit(): BaseSpiritId {
    return this._baseSpirit;
  }

  get volume(): Volume {
    return this._volume;
  }

  get price(): Money {
    return this._price;
  }

  /** null for a Classic, which needs none. */
  get accentColour(): AccentColour | null {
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

  /** Its photo: a Signature cocktail's, or null for a Classic. */
  get photo(): Photo | null {
    return this._photo;
  }

  /**
   * Replaces everything an Admin says about it in its form, and its photo with the one given, if any (see
   * CocktailEdit). Refuses, and changes nothing, what `create` refuses: so a Classic made Signature comes with a photo.
   */
  edit({ details, photo }: CocktailEdit): void {
    // Everything is checked before anything is assigned, so a refusal changes nothing.
    const photoAfter = photo ?? (details.signature ? this._photo : null);
    refuseBrokenRules({ details, photo: photoAfter });

    this._slug = details.slug;
    this._name = details.name;
    this._signature = details.signature;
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
    this._photo = photoAfter;
  }

  /** Gives it this photo, in place of the one it has. Refuses with ClassicWithPhotoError a Classic, which has none. */
  setPhoto(photo: Photo): void {
    if (!this._signature) throw new ClassicWithPhotoError();
    this._photo = photo;
  }

  /** Describes its photo with other words. Refuses with NoPhotoError when it has no photo. */
  changePhotoAlt(alt: LocalizedText): void {
    if (this._photo === null) throw new NoPhotoError();
    this._photo = this._photo.withAlt(alt);
  }

  /**
   * Would take its photo away, and so is always refused and never returns: with NoPhotoError when it has none (a
   * Classic), and with SignatureWithoutPhotoError when it has one (a Signature cocktail, which always keeps a photo).
   */
  removePhoto(): never {
    if (this._photo === null) throw new NoPhotoError();
    throw new SignatureWithoutPhotoError();
  }
}
