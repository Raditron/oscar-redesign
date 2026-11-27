import { Cocktail, type CocktailDetails } from '../../domain/cocktails/cocktail.ts';
import { inMenuOrder, shownToGuests } from '../../domain/cocktails/cocktail-lists.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { Photo } from '../../domain/cocktails/photo.ts';
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import type { PhotoStore } from '../ports/photo-store.ts';
import { CocktailNotFoundError } from './cocktail-errors.ts';

/**
 * The use cases for Cocktails, one method each. A service orchestrates: it loads and saves through the
 * CocktailRepository, keeps and discards photo files through the PhotoStore, and leaves every rule to the domain: the
 * Cocktail refuses a blank name and a featured Cocktail without a photo, cocktail-lists.ts orders them and picks the
 * ones guests see, and "no two share a slug" is asked of the repository here, since it is about all the Cocktails at
 * once.
 *
 * A photo is a file and a Cocktail is a document, and no one save covers both. So the order is always: keep the new
 * file, save the Cocktail, then discard the file it no longer uses. A Cocktail never points at a file that isn't there;
 * if the save fails, the new file is discarded again. Discarding never fails (see PhotoStore), so a saved change is
 * answered as saved, and a failed save with its own error: at worst a file stays in the folder, unused.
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

  /** Throws DuplicateSlugError when another Cocktail has the slug. A new Cocktail has no photo yet. */
  async add(details: CocktailDetails): Promise<Cocktail> {
    const cocktail = Cocktail.create(details);
    await this.refuseSlugOfAnother(cocktail);
    await this.cocktails.save(cocktail);
    return cocktail;
  }

  /** Throws CocktailNotFoundError when there is no Cocktail with that id, DuplicateSlugError when another has the slug. */
  async edit(id: string, details: CocktailDetails): Promise<Cocktail> {
    const cocktail = await this.found(id);
    cocktail.edit(details);
    await this.refuseSlugOfAnother(cocktail);
    await this.cocktails.save(cocktail);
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
   * at), and UnsupportedPhotoError when the upload isn't a JPEG, PNG or WebP image.
   */
  async setPhoto(id: string, upload: Uint8Array, alt: LocalizedText): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    const kept = await this.photos.keep(upload);
    try {
      cocktail.setPhoto(Photo.of({ ...kept, alt }));
      await this.cocktails.save(cocktail);
    } catch (error) {
      await this.photos.discard(kept.file);
      throw error;
    }
    await this.discardFileOf(before);
    return cocktail;
  }

  /** Describes the Cocktail's photo with other words. Throws CocktailNotFoundError, and NoPhotoError when it has none. */
  async changePhotoAlt(id: string, alt: LocalizedText): Promise<Cocktail> {
    const cocktail = await this.found(id);
    cocktail.changePhotoAlt(alt);
    await this.cocktails.save(cocktail);
    return cocktail;
  }

  /**
   * Takes the Cocktail's photo away, and its file. Throws CocktailNotFoundError, NoPhotoError when it has none, and
   * FeaturedWithoutPhotoError while it is featured.
   */
  async removePhoto(id: string): Promise<Cocktail> {
    const cocktail = await this.found(id);
    const before = cocktail.photo;
    cocktail.removePhoto();
    await this.cocktails.save(cocktail);
    await this.discardFileOf(before);
    return cocktail;
  }

  /** The Cocktail with that id. Throws CocktailNotFoundError when there is none. */
  private async found(id: string): Promise<Cocktail> {
    const cocktail = await this.cocktails.findById(id);
    if (cocktail === undefined) throw new CocktailNotFoundError();
    return cocktail;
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
