import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { Photo } from '../../../domain/shared/photo.ts';
import { PHOTOS_PATH } from './photos-router.ts';

/** A Photo (a Cocktail's, a Special night's Banner), as the site and the admin panel put it in an <img>. */
export interface PhotoJson {
  /**
   * Where the backend serves the file, from its own root: "photos/3f2a9c….webp". The site puts the backend's address
   * in front. It is a path, not a full address, because behind a host's proxy the backend can't be sure of its own.
   */
  readonly path: string;
  /** In pixels, for the <img>'s width and height, so the page keeps the photo's space before the file arrives. */
  readonly width: number;
  readonly height: number;
  /** What the photo shows, for guests who can't see it. */
  readonly alt: PlainLocalizedText;
}

export function photoJson(photo: Photo): PhotoJson {
  return { path: `${PHOTOS_PATH}/${photo.file}`, width: photo.width, height: photo.height, alt: photo.alt.toPlain() };
}
