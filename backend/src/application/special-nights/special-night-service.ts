import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import type { Photo } from '../../domain/shared/photo.ts';
import { refuseUnknownPicks } from '../../domain/special-nights/special-night-menu.ts';
import { inAdminListOrder } from '../../domain/special-nights/special-night-lists.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { SpecialNight, type SpecialNightDetails } from '../../domain/special-nights/special-night.ts';
import { PhotoFiles, type PhotoUpload } from '../photos/photo-files.ts';
import type { PhotoStore } from '../ports/photo-store.ts';
import { SpecialNightNotFoundError } from './special-night-errors.ts';

/** What the form sends for a new Special night: its details, and its Banner, uploaded with them. */
export interface NewSpecialNightInput {
  readonly details: SpecialNightDetails;
  readonly banner: PhotoUpload;
}

/**
 * The Banner as one Save of a night's form sends it: a new one, uploaded (its bytes and alt text), or the words for
 * the one it has (its alt text alone). There is no way to send none: a Special night always has its Banner.
 */
export type BannerChange = PhotoUpload | { readonly alt: LocalizedText };

/** What one Save of a Special night's form sends: which night, its details, and its Banner. */
export interface SpecialNightChange {
  readonly id: string;
  readonly details: SpecialNightDetails;
  readonly banner: BannerChange;
}

/** What the service is built from: where the nights are kept, the store their Banners go in, and the regular menu. */
export interface SpecialNightServiceParts {
  readonly nights: SpecialNightRepository;
  readonly banners: PhotoStore;
  /** The regular menu a night's Picks are of. */
  readonly cocktails: CocktailRepository;
  readonly categories: CategoryRepository;
}

/**
 * The use cases for Special nights, one method each. A service orchestrates: it loads and saves through the
 * SpecialNightRepository, keeps, copies and discards Banner files through the PhotoStore, and leaves every rule to the
 * domain: the night keeps its Banner and its menu and names its copy, special-night-lists.ts orders the nights, and
 * refuseUnknownPicks refuses a Pick of something the regular menu doesn't have: a rule about the night and the regular
 * menu at once, so the service asks the Cocktails' and the Categories' repositories what there is, and hands it in.
 *
 * A Banner is a file and a night is a document, and no one save covers both. So, as for a Cocktail's photo, the order
 * is always: keep the new file (uploaded, or copied), save the night, then discard the file it no longer uses
 * (PhotoFiles, application/photos/photo-files.ts). A night never points at a file that isn't there; if its save
 * fails, the new file is discarded again. Discarding never fails (see PhotoStore), so a saved change is answered as
 * saved.
 */
export class SpecialNightService {
  private readonly nights: SpecialNightRepository;
  private readonly banners: PhotoFiles;
  private readonly cocktails: CocktailRepository;
  private readonly categories: CategoryRepository;

  constructor({ nights, banners, cocktails, categories }: SpecialNightServiceParts) {
    this.nights = nights;
    this.banners = new PhotoFiles(banners);
    this.cocktails = cocktails;
    this.categories = categories;
  }

  /** What the admin panel lists: every Special night, by its Bulgarian title. */
  async listForAdmin(): Promise<SpecialNight[]> {
    return inAdminListOrder(await this.nights.findAll());
  }

  /**
   * Adds a Special night with its Banner. Throws what the night refuses, UnknownPickError for a Pick of something not on
   * the regular menu, and UnsupportedPhotoError when the Banner isn't a JPEG, PNG or WebP image.
   */
  async add({ details, banner }: NewSpecialNightInput): Promise<SpecialNight> {
    const create = async (kept: Photo) => {
      const night = SpecialNight.create({ details, banner: kept });
      await this.refuseUnknownPicksOf(night);
      await this.nights.save(night);
      return night;
    };
    return this.banners.withUploadKept({ upload: banner, work: create });
  }

  /**
   * Replaces the night's details, and its Banner with a new one uploaded, whose old file then goes; or, with alt text
   * alone, describes the Banner it has anew, the same file. Throws SpecialNightNotFoundError when there is no night with
   * that id (before an upload is looked at), what the night refuses, UnknownPickError, and UnsupportedPhotoError.
   */
  async edit({ id, details, banner }: SpecialNightChange): Promise<SpecialNight> {
    const night = await this.found(id);
    const before = night.banner;
    const change = async (kept: Photo) => {
      night.edit({ details, banner: kept });
      await this.refuseUnknownPicksOf(night);
      await this.nights.save(night);
    };
    await ('bytes' in banner ? this.banners.withUploadKept({ upload: banner, work: change }) : change(before.withAlt(banner.alt)));
    if (night.banner.file !== before.file) await this.banners.discardFileOf(before);
    return night;
  }

  /**
   * Adds a copy of the night (see SpecialNight.duplicate), with a copy of its Banner in a file of its own, so that
   * deleting either night leaves the other its Banner. Throws SpecialNightNotFoundError.
   */
  async duplicate(id: string): Promise<SpecialNight> {
    const night = await this.found(id);
    const copy = async (banner: Photo) => {
      const duplicated = night.duplicate({ banner });
      await this.nights.save(duplicated);
      return duplicated;
    };
    return this.banners.withCopyKept({ photo: night.banner, work: copy });
  }

  /** Throws SpecialNightNotFoundError when there is no night with that id. Its Banner's file goes with it. */
  async delete(id: string): Promise<void> {
    const night = await this.found(id);
    if (!(await this.nights.delete(id))) throw new SpecialNightNotFoundError();
    await this.banners.discardFileOf(night.banner);
  }

  /**
   * Would take the night's Banner away, which it never allows, so it never returns. Throws SpecialNightNotFoundError,
   * and BannerRequiredError.
   */
  async removeBanner(id: string): Promise<never> {
    return (await this.found(id)).removeBanner();
  }

  /**
   * Refuses a night whose menu picks something the regular menu doesn't have (UnknownPickError): deleted meanwhile, in
   * another tab. Nothing is saved before this passes, so a refused night leaves the stored one as it was.
   */
  private async refuseUnknownPicksOf(night: SpecialNight): Promise<void> {
    if (night.picks.length === 0) return;
    refuseUnknownPicks({ picks: night.picks, cocktails: await this.cocktails.findAll(), categories: await this.categories.findAll() });
  }

  /** The Special night with that id. Throws SpecialNightNotFoundError when there is none. */
  private async found(id: string): Promise<SpecialNight> {
    const night = await this.nights.findById(id);
    if (night === undefined) throw new SpecialNightNotFoundError();
    return night;
  }
}
