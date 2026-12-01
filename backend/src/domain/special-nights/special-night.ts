import { DomainError } from '../shared/domain-error.ts';
import { LocalizedText } from '../shared/localized-text.ts';
import type { Photo } from '../shared/photo.ts';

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

/**
 * What an Admin says about a Special night in its form: everything but its identity and its Banner. (#48 adds its
 * menu here.)
 */
export interface SpecialNightDetails {
  /** "Хелоуин" / "Halloween": the night's name, the page's main heading while it is on. */
  readonly title: LocalizedText;
  /** A line or two under the title, e.g. "DJ from 22:00, dress code black"; null for none. */
  readonly shortText: LocalizedText | null;
}

/** Everything a Special night is built from, passed in as one object: its id, its details, and its Banner. */
export interface SpecialNightState {
  readonly id: string;
  readonly details: SpecialNightDetails;
  /** Always there: a Special night is never without its Banner. */
  readonly banner: Photo;
}

/** A new Special night, as an Admin adds it: its details, and its Banner. */
export type NewSpecialNight = Omit<SpecialNightState, 'id'>;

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
 * A themed night the bar runs, such as Halloween, New Year's Eve or a guest bartender: a title, an optional short text
 * and a Banner (and, from #48, a menu of its own). An Admin makes as many as they like, and keeps them until they are
 * deleted, to switch them on again another time. It is not an Event: an Event is a date on the home page's gig list.
 *
 * Its own aggregate, like a Cocktail: nothing inside it has an identity of its own. Its title and short text are
 * LocalizedTexts, so neither can be blank in one language. Its Banner is a Photo, a file the backend keeps, held apart
 * from the details as a Cocktail's photo is. A Special night always has one: its type says so, and refuseWithoutBanner
 * holds a caller to it when the caller's type doesn't. It can be replaced, never taken away.
 *
 * Whether a night is on (#49) is not kept here: one pointer, apart from every night, names the one that is, so that
 * switching from one night to another is a single write.
 */
export class SpecialNight {
  private readonly _id: string;
  private _title: LocalizedText;
  private _shortText: LocalizedText | null;
  private _banner: Photo;

  private constructor({ id, details, banner }: SpecialNightState) {
    this._id = id;
    this._title = details.title;
    this._shortText = details.shortText;
    this._banner = banner;
  }

  /** A new Special night, with an id of its own. Refuses one without its Banner with BannerRequiredError. */
  static create(night: NewSpecialNight): SpecialNight {
    refuseWithoutBanner(night.banner);
    return new SpecialNight({ id: crypto.randomUUID(), ...night });
  }

  /**
   * A Special night that already exists, as the repository loads it back, with the id and Banner it has. Its parts
   * (LocalizedTexts, a Photo) are made through their own factories on the way, so a stored document that breaks one of
   * their rules is refused before it gets here; one without its Banner is refused here, as `create` refuses it.
   */
  static restore(state: SpecialNightState): SpecialNight {
    refuseWithoutBanner(state.banner);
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

  get banner(): Photo {
    return this._banner;
  }

  /**
   * Replaces everything an Admin says about it in its form, and its Banner with the one given. Refuses none with
   * BannerRequiredError, and then changes nothing.
   */
  edit({ details, banner }: SpecialNightEdit): void {
    refuseWithoutBanner(banner);
    this._title = details.title;
    this._shortText = details.shortText;
    this._banner = banner;
  }

  /**
   * A new Special night made from this one, with an id of its own: its title marked as the copy ("Хелоуин (копие)" /
   * "Halloween (copy)"), the same short text (and, from #48, the same menu), and the `banner` given, which is meant to
   * be a copy of this one's in a file of its own, so that deleting either night never takes the other's Banner with it.
   */
  duplicate({ banner }: { readonly banner: Photo }): SpecialNight {
    const title = LocalizedText.of({ bg: `${this._title.bg} (копие)`, en: `${this._title.en} (copy)` });
    return SpecialNight.create({ details: { title, shortText: this._shortText }, banner });
  }

  /** Would take its Banner away, and so is always refused with BannerRequiredError and never returns. */
  removeBanner(): never {
    throw new BannerRequiredError();
  }
}
