/** A photo as the PhotoStore keeps it: the file's name, and its size in pixels once made ready for the site. */
export interface KeptPhoto {
  readonly file: string;
  readonly width: number;
  readonly height: number;
}

/** A kept photo's file as it is served: its name, what kind of image it is, and its bytes. */
export interface PhotoFile {
  readonly file: string;
  /** The image's media type, as the Content-Type header names it: "image/webp". */
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** An upload the PhotoStore can't make a photo of: not a JPEG, PNG or WebP image, or one that can't be read. */
export class UnsupportedPhotoError extends Error {
  override readonly name = 'UnsupportedPhotoError';

  constructor() {
    super('The photo must be a JPEG, PNG or WebP image. This file is another kind, or can’t be read.');
  }
}

/**
 * Port: where photos (Cocktails' photos, Special nights' Banners) are kept, each as a file under a name of its own, and
 * how an uploaded image becomes one. The adapter decides where they are kept, the file's name, its format and its size
 * (in the database, WebP, at most as wide as the store was made for, today), so the application never touches a
 * database's files or an image library.
 */
export interface PhotoStore {
  /**
   * Makes the uploaded image ready for the site and keeps it, under a new name of its own that no other photo has
   * had. Refuses with UnsupportedPhotoError an upload that isn't a JPEG, PNG or WebP image.
   */
  keep(upload: Uint8Array): Promise<KeptPhoto>;
  /**
   * Keeps a copy of a kept photo's file under a new name of its own that no other photo has had, never over a file
   * that is there, and returns that name: the same photo, byte for byte, for another use, so that discarding either
   * file leaves the other.
   */
  copy(file: string): Promise<string>;
  /**
   * Removes a kept photo's file as well as it can, and never fails: it is called once a change is saved, or to undo a
   * file nothing uses, and neither may fail on it. One that is already gone is gone either way; one that can't be
   * removed stays, used by nothing, and the adapter reports it.
   */
  discard(file: string): Promise<void>;
  /** The kept photo's file of that name, to serve it, or null when no photo has that name. */
  find(file: string): Promise<PhotoFile | null>;
}
