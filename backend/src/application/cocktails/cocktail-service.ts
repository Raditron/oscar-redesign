import { Cocktail, type CocktailDetails } from '../../domain/cocktails/cocktail.ts';
import { inMenuOrder, shownToGuests } from '../../domain/cocktails/cocktail-lists.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { Photo } from '../../domain/cocktails/photo.ts';
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import type { PhotoStore } from '../ports/photo-store.ts';
import { CocktailNotFoundError } from './cocktail-errors.ts';

/** A photo as an Admin uploads it: the image's bytes, as sent, and what it shows. */
export interface PhotoUpload {
  readonly bytes: Uint8Array;
  readonly alt: LocalizedText;
}

/** What one Save of a Cocktail's form sends: its details, and the photo uploaded with them, or null for none. */
export interface CocktailInput {
  readonly details: CocktailDetails;
  readonly photo: PhotoUpload | null;
}

/**
 * The use cases for Cocktails, one method each. A service orchestrates: it loads and saves through the
 * CocktailRepository, keeps and discards photo files through the PhotoStore, and leaves every rule to the domain: the
 * Cocktail refuses what its kind can't be (a Signature cocktail without a photo, a Classic with one, …),
 * cocktail-lists.ts orders them and picks the ones guests see, and "no two share a slug" is asked of the repository
 * here, since it is about all the Cocktails at once.
 *
 * A photo is a file and a Cocktail is a document, and no one save covers both. So the order is always: keep the new
 * file, save the Cocktail, then discard the file it no longer uses. A Cocktail never points at a file that isn't there;
 * if the Cocktail refuses the photo, or the save fails, the new file is discarded again. Discarding never fails (see
 * PhotoStore), so a saved change is answered as saved, and a failed save with its own error: at worst a file stays in
 * the folder, unused.
 */
export class CocktailService {
  private readonly cocktails: CocktailRepository;
  private readonly photos: PhotoStore;

  constructor(cocktails: CocktailRepository, photos: PhotoStore) {
    this.cocktails = cocktails;
    this.photos = photos;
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
   * DuplicateSlugError when another Cocktail has the slug, and UnsupportedPhotoError when the photo isn't a JPEG, PNG
   * or WebP image.
   */
  async add({ details, photo }: CocktailInput): Promise<Cocktail> {
    const create = async (kept: Photo | null) => {
      const cocktail = Cocktail.create({ details, photo: kept });
      await this.refuseSlugOfAnother(cocktail);
      await this.cocktails.save(cocktail);
      return cocktail;
    };
    return photo === null ? create(null) : this.withPhotoKept(photo, create);
  }

  /**
   * Replaces the Cocktail's details, and its photo when one comes with them; the file of a photo it no longer has then
   * goes (replaced, or let go as it is made a Classic). Throws CocktailNotFoundError when there is no Cocktail with that
   * id (before the photo is looked at), what the Cocktail refuses, DuplicateSlugError when another has the slug, and
   * UnsupportedPhotoError.
   */
  async edit({ id, details, photo }: CocktailInput & { readonly id: string }): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    const change = async (kept?: Photo) => {
      cocktail.edit({ details, photo: kept });
      await this.refuseSlugOfAnother(cocktail);
      await this.cocktails.save(cocktail);
    };
    await (photo === null ? change() : this.withPhotoKept(photo, change));
    if (cocktail.photo?.file !== before?.file) await this.discardFileOf(before);
    return cocktail;
  }

  /** Throws CocktailNotFoundError when there is no Cocktail with that id. Its photo's file goes with it. */
  async delete(id: string): Promise<void> {
    const cocktail = await this.found(id);
    if (!(await this.cocktails.delete(id))) throw new CocktailNotFoundError();
    await this.discardFileOf(cocktail.photo);
  }

  /**
   * Gives the Cocktail a photo made from the uploaded image, described by `alt`, in place of the one it had, whose
   * file then goes. Throws CocktailNotFoundError when there is no Cocktail with that id (before the upload is looked
   * at), ClassicWithPhotoError for a Classic, and UnsupportedPhotoError when the upload isn't a JPEG, PNG or WebP image.
   */
  async setPhoto({ id, photo }: { readonly id: string; readonly photo: PhotoUpload }): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    await this.withPhotoKept(photo, async (kept) => {
      cocktail.setPhoto(kept);
      await this.cocktails.save(cocktail);
    });
    await this.discardFileOf(before);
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

  /** Keeps the uploaded photo's file, and does `work` with the Photo made of it. If `work` throws, the file goes again. */
  private async withPhotoKept<T>(photo: PhotoUpload, work: (kept: Photo) => Promise<T>): Promise<T> {
    const kept = await this.photos.keep(photo.bytes);
    try {
      return await work(Photo.of({ ...kept, alt: photo.alt }));
    } catch (error) {
      await this.photos.discard(kept.file);
      throw error;
    }
  }

  /** Removes the file of a photo the Cocktail no longer has, when it had one. Never fails (see PhotoStore). */
  private async discardFileOf(photo: Photo | null): Promise<void> {
    if (photo !== null) await this.photos.discard(photo.file);
  }

  /** Nothing is saved before this passes, so a refused Cocktail leaves the stored one as it was. */
  private async refuseSlugOfAnother(cocktail: Cocktail): Promise<void> {
    refuseSlugHeldByAnother(await this.cocktails.findBySlug(cocktail.slug), cocktail.id);
  }
}
