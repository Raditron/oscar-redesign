// What the services that keep photos share: a Cocktail's photo and a Special night's Banner are both a Photo, uploaded
// the same way and kept by a PhotoStore, and both are a file next to a document, which no one save covers. So the order
// is always the same, and written once here: keep the new file (an upload, or a copy), save the document, then discard
// the file it no longer uses. A document never points at a file that isn't there, and a failed save leaves no new
// file behind.
import type { LocalizedText } from '../../domain/shared/localized-text.ts';
import { Photo } from '../../domain/shared/photo.ts';
import type { PhotoStore } from '../ports/photo-store.ts';

/** A photo as an Admin uploads it: the image's bytes, as sent, and what it shows. */
export interface PhotoUpload {
  readonly bytes: Uint8Array;
  readonly alt: LocalizedText;
}

/** What to do with a newly kept photo: give it to its aggregate and save. */
type Work<T> = (kept: Photo) => Promise<T>;

/**
 * The files of one service's photos, kept in its PhotoStore in that order. Each service makes its own, with its own
 * store (a Cocktail's photos and a Special night's Banners are kept at different widths).
 */
export class PhotoFiles {
  private readonly store: PhotoStore;

  constructor(store: PhotoStore) {
    this.store = store;
  }

  /**
   * Keeps the uploaded photo's file, and does `work` with the Photo made of it. If `work` throws (the aggregate refuses
   * the photo, or the save fails), the file goes again. Throws UnsupportedPhotoError, before `work`, when the upload
   * isn't a JPEG, PNG or WebP image.
   */
  async withUploadKept<T>({ upload, work }: { readonly upload: PhotoUpload; readonly work: Work<T> }): Promise<T> {
    const kept = await this.store.keep(upload.bytes);
    return this.discardedIfItFails({ file: kept.file, work: () => work(Photo.of({ ...kept, alt: upload.alt })) });
  }

  /**
   * Keeps a copy of `photo`'s file, a file of its own, and does `work` with the Photo in it: the same size and alt
   * text, another file. If `work` throws, the copy goes again.
   */
  async withCopyKept<T>({ photo, work }: { readonly photo: Photo; readonly work: Work<T> }): Promise<T> {
    const file = await this.store.copy(photo.file);
    return this.discardedIfItFails({ file, work: () => work(photo.inFile(file)) });
  }

  /** Removes the file of a photo that is no longer used, when there was one. Never fails (see PhotoStore). */
  async discardFileOf(photo: Photo | null): Promise<void> {
    if (photo !== null) await this.store.discard(photo.file);
  }

  /** Does `work`; if it throws, the newly kept `file` goes again, and the error goes on. */
  private async discardedIfItFails<T>({ file, work }: { readonly file: string; readonly work: () => Promise<T> }): Promise<T> {
    try {
      return await work();
    } catch (error) {
      await this.store.discard(file);
      throw error;
    }
  }
}
