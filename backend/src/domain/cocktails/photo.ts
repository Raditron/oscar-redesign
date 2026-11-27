import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';

/** A photo's file name that isn't one plain name: a folder in it, a dot at the start, no extension, or nothing. */
export class InvalidPhotoFileError extends DomainError {
  override readonly name = 'InvalidPhotoFileError';

  constructor(file: string) {
    super(`A photo is kept as one file in the photos folder, named like "3f2a9c.webp", not "${file}".`);
  }
}

/** A photo's width or height that isn't a whole number of pixels above 0. */
export class InvalidPhotoSizeError extends DomainError {
  override readonly name = 'InvalidPhotoSizeError';

  constructor(width: number, height: number) {
    super(`A photo's width and height are whole numbers of pixels above 0, not ${width} × ${height}.`);
  }
}

/** What a Photo is made of, passed in as one object. */
export interface PhotoDetails {
  /** The file's name in the photos folder: "3f2a9c….webp". The backend picks it; it is never the uploaded file's. */
  readonly file: string;
  /** In pixels, as the file is kept. */
  readonly width: number;
  readonly height: number;
  /** What the photo shows, for guests who can't see it. */
  readonly alt: LocalizedText;
}

/**
 * Letters, digits, "-" and "_", then one extension: a plain file name. No "/" or "\" (a folder), no ".." and no
 * leading dot, so it can only ever name a file inside the photos folder, both on disk and in the photo's address.
 */
const PLAIN_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[a-z0-9]+$/;

const isPixels = (value: number): boolean => Number.isInteger(value) && value > 0;

/**
 * A Cocktail's photo: which file in the photos folder it is, how big it is, and what it shows, in both languages.
 *
 * Why the alt text lives here and not on the Cocktail: it describes this photo. With no photo there is nothing to
 * describe, and with one there must be a description, so keeping them as one value makes both rules hold by shape.
 * Its width and height let the site keep the photo's space before the file arrives, so the page doesn't jump.
 */
export class Photo {
  private readonly _file: string;
  private readonly _width: number;
  private readonly _height: number;
  private readonly _alt: LocalizedText;

  private constructor({ file, width, height, alt }: PhotoDetails) {
    this._file = file;
    this._width = width;
    this._height = height;
    this._alt = alt;
  }

  /** Refuses with InvalidPhotoFileError a file name that isn't one plain name, and with InvalidPhotoSizeError a bad size. */
  static of(details: PhotoDetails): Photo {
    if (!PLAIN_FILE_NAME.test(details.file)) throw new InvalidPhotoFileError(details.file);
    if (!isPixels(details.width) || !isPixels(details.height)) throw new InvalidPhotoSizeError(details.width, details.height);
    return new Photo(details);
  }

  get file(): string {
    return this._file;
  }

  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  get alt(): LocalizedText {
    return this._alt;
  }

  /** The same photo, described with other words. A Photo is a value, so it is a new one; this one is unchanged. */
  withAlt(alt: LocalizedText): Photo {
    return new Photo({ file: this._file, width: this._width, height: this._height, alt });
  }
}
