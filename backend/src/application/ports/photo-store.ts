/** A photo as the PhotoStore keeps it: the file's name, and its size in pixels once made ready for the site. */
export interface KeptPhoto {
  readonly file: string;
  readonly width: number;
  readonly height: number;
}

/** An upload the PhotoStore can't make a photo of: not a JPEG, PNG or WebP image, or one that can't be read. */
export class UnsupportedPhotoError extends Error {
  override readonly name = 'UnsupportedPhotoError';

  constructor() {
    super('The photo must be a JPEG, PNG or WebP image. This file is another kind, or can’t be read.');
  }
}

/**
 * Port: where Cocktails' photos are kept as files, and how an uploaded image becomes one. The adapter decides the
 * file's name, its format and its size (a folder on the backend's disk, WebP at most 1120 px wide, today), so the
 * application never touches a file system or an image library.
 */
export interface PhotoStore {
  /**
   * Makes the uploaded image ready for the site and keeps it, under a new name of its own that no other photo has
   * had. Refuses with UnsupportedPhotoError an upload that isn't a JPEG, PNG or WebP image.
   */
  keep(upload: Uint8Array): Promise<KeptPhoto>;
  /**
   * Removes a kept photo's file as well as it can, and never fails: it is called once a change is saved, or to undo a
   * file nothing uses, and neither may fail on it. One that is already gone is gone either way; one that can't be
   * removed stays in the folder, used by nothing, and the adapter reports it.
   */
  discard(file: string): Promise<void>;
}
