import { DomainError } from '../shared/domain-error.ts';

/** Text that isn't an Instagram handle. */
export class InvalidInstagramHandleError extends DomainError {
  override readonly name = 'InvalidInstagramHandleError';

  constructor(text: string) {
    super(`An Instagram handle is letters, digits, dots and underscores, such as "oscarclub_official", not "${text}".`);
  }
}

const HANDLE = /^[A-Za-z0-9._]+$/;

/**
 * The bar's name on Instagram, "oscarclub_official": the handle alone, not a link. The site builds the profile link
 * (instagram.com/…), the message link (ig.me/m/…) and the "@…" it shows from it, so the handle is all it keeps.
 */
export class InstagramHandle {
  private readonly text: string;

  private constructor(text: string) {
    this.text = text;
  }

  /** Refuses with InvalidInstagramHandleError anything that can't be a handle, such as a link or text with spaces. */
  static parse(text: string): InstagramHandle {
    if (!HANDLE.test(text)) throw new InvalidInstagramHandleError(text);
    return new InstagramHandle(text);
  }

  toString(): string {
    return this.text;
  }
}
