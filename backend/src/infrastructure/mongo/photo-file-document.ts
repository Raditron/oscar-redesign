import { Binary } from 'mongodb';
import type { PhotoFile } from '../../application/ports/photo-store.ts';

/** The collection every photo's file is kept in, Cocktails' photos and Special nights' Banners alike. */
export const PHOTOS_COLLECTION = 'photos';

/**
 * How a photo's file is kept in the `photos` collection: one document per file, named by the file's name, which is the
 * document's `_id` and so unique by itself. The name is the one the photo's document (a Cocktail's, a Special night's,
 * see photo-document.ts) points at, and the one in the photo's address, /photos/<file>. A file is at most a few hundred
 * kB (sharp makes it so), far below the 16 MB a document may hold, so it is kept whole, in `bytes`.
 */
export interface PhotoFileDocument {
  /** The file's name: "3f2a9c….webp". */
  readonly _id: string;
  /** The image's media type, as it is served: "image/webp". */
  readonly contentType: string;
  readonly bytes: Binary;
  /** In bytes: the length of `bytes`, kept beside them so the collection can be looked over without reading them. */
  readonly size: number;
  readonly createdAt: Date;
}

/** What a photo's file document is made of, passed in as one object. */
export interface PhotoFileDetails {
  readonly file: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly createdAt: Date;
}

export function toPhotoFileDocument({ file, contentType, bytes, createdAt }: PhotoFileDetails): PhotoFileDocument {
  return { _id: file, contentType, bytes: new Binary(bytes), size: bytes.byteLength, createdAt };
}

export function toPhotoFile(document: PhotoFileDocument): PhotoFile {
  return { file: document._id, contentType: document.contentType, bytes: document.bytes.value() };
}
