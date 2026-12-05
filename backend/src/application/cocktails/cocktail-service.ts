import type { BaseSpiritRepository } from '../../domain/base-spirits/base-spirit-repository.ts';
import { refuseUnknownBaseSpirit } from '../../domain/base-spirits/cocktail-base-rules.ts';
import { Cocktail, type CocktailDetails } from '../../domain/cocktails/cocktail.ts';
import { inMenuOrder, shownToGuests } from '../../domain/cocktails/cocktail-lists.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import type { Photo } from '../../domain/shared/photo.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';
import { PhotoFiles, type PhotoUpload } from '../photos/photo-files.ts';
import type { PhotoStore } from '../ports/photo-store.ts';
import { dropFromEveryNight } from '../special-nights/drop-picks.ts';
import { CocktailNotFoundError } from './cocktail-errors.ts';

/** What one Save of a Cocktail's form sends: its details, and the photo uploaded with them, or null for none. */
export interface CocktailInput {
  readonly details: CocktailDetails;
  readonly photo: PhotoUpload | null;
}

/**
 * What the service is built from: where the Cocktails are kept, the store of their photos, the Special nights, and the
 * Base spirits.
 */
export interface CocktailServiceParts {
  readonly cocktails: CocktailRepository;
  readonly photos: PhotoStore;
  /** The Special nights, whose menus may pick a Cocktail: a deleted one is taken off them. */
  readonly nights: SpecialNightRepository;
  /** The list a Cocktail's base spirit is one of (#58). */
  readonly baseSpirits: BaseSpiritRepository;
}

/**
 * The use cases for Cocktails, one method each. A service orchestrates: it loads and saves through the
 * CocktailRepository, keeps and discards photo files through the PhotoStore, and leaves every rule to the domain: the
 * Cocktail refuses what its kind can't be (a Signature cocktail without a photo, a Classic with one, …),
 * cocktail-lists.ts orders them and picks the ones guests see, "no two share a slug" is asked of the repository here,
 * since it is about all the Cocktails at once, and a Cocktail's base spirit is checked against the list the Admin keeps
 * (refuseUnknownBaseSpirit, #58) as it is added or changed, never as it is read.
 *
 * A photo is a file and a Cocktail is a document, and no one save covers both. So the order is always: keep the new
 * file, save the Cocktail, then discard the file it no longer uses (PhotoFiles, which a Special night's Banner
 * shares). A Cocktail never points at a file that isn't there; if the Cocktail refuses the photo, or the save fails,
 * the new file is discarded again. Discarding never fails (see PhotoStore), so a saved change is answered
 * as saved, and a failed save with its own error: at worst a file stays kept, unused.
 */
export class CocktailService {
  private readonly cocktails: CocktailRepository;
  private readonly photos: PhotoFiles;
  /** The Special nights, whose menus may pick a Cocktail: a deleted one is taken off them. */
  private readonly nights: SpecialNightRepository;
  private readonly baseSpirits: BaseSpiritRepository;

  constructor({ cocktails, photos, nights, baseSpirits }: CocktailServiceParts) {
    this.cocktails = cocktails;
    this.photos = new PhotoFiles(photos);
    this.nights = nights;
    this.baseSpirits = baseSpirits;
  }

  /** What guests see: the Cocktails that aren't hidden, in the bar's order. */
  async listForGuests(): Promise<Cocktail[]> {
    return shownToGuests(await this.cocktails.findAll());
  }

  /** What the admin panel lists: every Cocktail, hidden ones included, in the bar's order. */
  async listForAdmin(): Promise<Cocktail[]> {
    return inMenuOrder(await this.cocktails.findAll());
  }

  /**
   * Adds a Cocktail: a Signature cocktail with its photo, a Classic with none. Throws what the Cocktail refuses,
   * UnknownBaseSpiritError when its base spirit isn't on the list, DuplicateSlugError when another Cocktail has the
   * slug, and UnsupportedPhotoError when the photo isn't a JPEG, PNG or WebP image.
   */
  async add({ details, photo }: CocktailInput): Promise<Cocktail> {
    const create = async (kept: Photo | null) => {
      const cocktail = Cocktail.create({ details, photo: kept });
      await this.refuseUnknownBaseOf(cocktail);
      await this.refuseSlugOfAnother(cocktail);
      await this.cocktails.save(cocktail);
      return cocktail;
    };
    return photo === null ? create(null) : this.photos.withUploadKept({ upload: photo, work: create });
  }

  /**
   * Replaces the Cocktail's details, and its photo when one comes with them; the file of a photo it no longer has then
   * goes (replaced, or let go as it is made a Classic). Throws CocktailNotFoundError when there is no Cocktail with that
   * id (before the photo is looked at), what the Cocktail refuses, UnknownBaseSpiritError, DuplicateSlugError when
   * another has the slug, and UnsupportedPhotoError.
   */
  async edit({ id, details, photo }: CocktailInput & { readonly id: string }): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    const change = async (kept?: Photo) => {
      cocktail.edit({ details, photo: kept });
      await this.refuseUnknownBaseOf(cocktail);
      await this.refuseSlugOfAnother(cocktail);
      await this.cocktails.save(cocktail);
    };
    await (photo === null ? change() : this.photos.withUploadKept({ upload: photo, work: change }));
    if (cocktail.photo?.file !== before?.file) await this.photos.discardFileOf(before);
    return cocktail;
  }

  /**
   * Deletes the Cocktail, and its photo's file with it; then takes it off every Special night that picked it
   * (dropFromEveryNight). Throws CocktailNotFoundError when there is no Cocktail with that id, but only once it is taken
   * off the nights all the same: a delete whose drop failed part-way, asked again, finishes it.
   */
  async delete(id: string): Promise<void> {
    const deleted = await this.deletedWithItsPhoto(id);
    await dropFromEveryNight({ nights: this.nights, picked: { kind: 'cocktail', id } });
    if (!deleted) throw new CocktailNotFoundError();
  }

  /** Deletes the Cocktail with that id, and then its photo's file; false when there is none. */
  private async deletedWithItsPhoto(id: string): Promise<boolean> {
    const cocktail = await this.cocktails.findById(id);
    if (cocktail === undefined || !(await this.cocktails.delete(id))) return false;
    await this.photos.discardFileOf(cocktail.photo);
    return true;
  }

  /**
   * Gives the Cocktail a photo made from the uploaded image, described by `alt`, in place of the one it had, whose
   * file then goes. Throws CocktailNotFoundError when there is no Cocktail with that id (before the upload is looked
   * at), ClassicWithPhotoError for a Classic, and UnsupportedPhotoError when the upload isn't a JPEG, PNG or WebP image.
   */
  async setPhoto({ id, photo }: { readonly id: string; readonly photo: PhotoUpload }): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    const setPhoto = async (kept: Photo) => {
      cocktail.setPhoto(kept);
      await this.cocktails.save(cocktail);
    };
    await this.photos.withUploadKept({ upload: photo, work: setPhoto });
    await this.photos.discardFileOf(before);
    return cocktail;
  }

  /** Describes the Cocktail's photo with other words. Throws CocktailNotFoundError, and NoPhotoError when it has none. */
  async changePhotoAlt({ id, alt }: { readonly id: string; readonly alt: LocalizedText }): Promise<Cocktail> {
    const cocktail = await this.found(id);
    cocktail.changePhotoAlt(alt);
    await this.cocktails.save(cocktail);
    return cocktail;
  }

  /**
   * Would take the Cocktail's photo away, which its rules never allow, so it never returns. Throws
   * CocktailNotFoundError, NoPhotoError when it has none (a Classic), and SignatureWithoutPhotoError when it has one (a
   * Signature cocktail keeps its photo).
   */
  async removePhoto(id: string): Promise<never> {
    return (await this.found(id)).removePhoto();
  }

  /** The Cocktail with that id. Throws CocktailNotFoundError when there is none. */
  private async found(id: string): Promise<Cocktail> {
    const cocktail = await this.cocktails.findById(id);
    if (cocktail === undefined) throw new CocktailNotFoundError();
    return cocktail;
  }

  /**
   * Its base spirit, one on the list as it is now (deleted meanwhile, in another tab, it isn't). Nothing is saved before
   * this passes, so a refused Cocktail leaves the stored one as it was.
   */
  private async refuseUnknownBaseOf(cocktail: Cocktail): Promise<void> {
    refuseUnknownBaseSpirit({ baseSpirit: cocktail.baseSpirit, baseSpirits: await this.baseSpirits.findAll() });
  }

  /** Nothing is saved before this passes, so a refused Cocktail leaves the stored one as it was. */
  private async refuseSlugOfAnother(cocktail: Cocktail): Promise<void> {
    refuseSlugHeldByAnother(await this.cocktails.findBySlug(cocktail.slug), cocktail.id);
  }
}
