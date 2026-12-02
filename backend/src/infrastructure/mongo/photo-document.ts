import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Photo } from '../../domain/shared/photo.ts';

/**
 * A Photo as it is kept, inside the document of what it belongs to (a Cocktail's, a Special night's). The file itself
 * is in the `photos` collection (photo-file-document.ts), under the name `file` gives.
 */
export interface PhotoDocument {
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly alt: PlainLocalizedText;
}

export function toPhotoDocument(photo: Photo): PhotoDocument {
  return { file: photo.file, width: photo.width, height: photo.height, alt: photo.alt.toPlain() };
}

/** The way back goes through the domain's own factories, so a stored photo that breaks a rule is refused. */
export function toPhoto(document: PhotoDocument): Photo {
  return Photo.of({ file: document.file, width: document.width, height: document.height, alt: LocalizedText.of(document.alt) });
}
