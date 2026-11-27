import { DomainError } from '../shared/domain-error.ts';

/** Text that isn't a path to one of the site's own images. */
export class InvalidImagePathError extends DomainError {
  override readonly name = 'InvalidImagePathError';

  constructor(text: string) {
    super(`A cocktail's photo is one of the site's own images, given by its path, e.g. "assets/img/cocktails/taratorw.webp", not "${text}".`);
  }
}

/** A scheme: letters, then a colon, as in "https:", "javascript:" or "data:". */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** A host: two slashes, or two backslashes or a mix, which browsers read as "//". */
const HOST = /^[/\\]{2}/;
/** Control characters, which browsers drop from an address: "java\tscript:" would become "javascript:". */
const CONTROL = /[\u0000-\u001f\u007f]/;

/**
 * Where a Cocktail's photo is: a path to one of the site's own images, "assets/img/cocktails/taratorw.webp". Kept as
 * given; whether the file exists is the site's business (the admin panel offers only the images it has).
 *
 * Why it refuses a scheme or a host: the site writes the path into an `<img src>`, so a "javascript:" URL, or a photo
 * from another site, must never get there.
 */
export class ImagePath {
  private readonly text: string;

  private constructor(text: string) {
    this.text = text;
  }

  /** Refuses with InvalidImagePathError blank text, and text with a scheme ("https:", "javascript:") or a host ("//…"). */
  static parse(text: string): ImagePath {
    // Browsers ignore leading and trailing spaces in an address, so the checks look at the trimmed text.
    const path = text.trim();
    if (path === '' || SCHEME.test(path) || HOST.test(path) || CONTROL.test(path)) {
      throw new InvalidImagePathError(text);
    }
    return new ImagePath(path);
  }

  toString(): string {
    return this.text;
  }
}
