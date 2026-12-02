import { DomainError } from './domain-error.ts';
import type { LocalizedText } from './localized-text.ts';

/** A photo's file name that isn't one plain name: a folder in it, a dot at the start, no extension, or nothing. */
export class InvalidPhotoFileError extends DomainError {
  override readonly name = 'InvalidPhotoFileError';

  constructor(file: string) {
    super(`A photo is kept as one file under a plain name, like "3f2a9c.webp", not "${file}".`);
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
  /** The file's name among the kept photos: "3f2a9c….webp". The backend picks it; it is never the uploaded file's. */
  readonly file: string;
  /** In pixels, as the file is kept. */
  readonly width: number;
  readonly height: number;
  /** What the photo shows, for guests who can't see it. */
  readonly alt: LocalizedText;
}

/**
 * Letters, digits, "-" and "_", then one extension: a plain file name. No "/" or "\" (a folder), no ".." and no
 * leading dot, so it can only ever name one kept photo, in the photo's address too.
 */
const PLAIN_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*\.[a-z0-9]+$/;

/**
 * Whether `file` could be a photo's file name: one plain name, as a Photo requires. What asks for a photo by its name
 * (a guest's browser, the migration reading a folder) checks it with this before looking.
 */
export const isPhotoFileName = (file: string): boolean => PLAIN_FILE_NAME.test(file);

const isPixels = (value: number): boolean => Number.isInteger(value) && value > 0;

/**
 * What an Admin uploads to be shown on the site, kept by the backend as a file of its own: which file it is, how big it is,
 * and what it shows, in both languages. A Signature cocktail's photo is one, and so is a Special night's Banner, so it lives among the
 * values several aggregates share.
 *
 * Why the alt text lives here and not on the Cocktail or the Special night: it describes this photo. With no photo
 * there is nothing to describe, and with one there must be a description, so keeping them as one value makes both
 * rules hold by shape.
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
    if (!isPhotoFileName(details.file)) throw new InvalidPhotoFileError(details.file);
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

  /**
   * The same photo kept in another file, a copy of this one's (a duplicated Special night's Banner): the same size and
   * alt text. A new Photo; this one is unchanged. Refuses a file name that isn't one plain name, as `of` does.
   */
  inFile(file: string): Photo {
    return Photo.of({ file, width: this._width, height: this._height, alt: this._alt });
  }
}
