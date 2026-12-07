import { DomainError } from './domain-error.ts';

/** Text that can't be a Slug: capitals, spaces, Cyrillic, a hyphen at either end. */
export class InvalidSlugError extends DomainError {
  override readonly name = 'InvalidSlugError';

  constructor(text: string) {
    super(`A slug is lower-case Latin letters and digits, with single hyphens between them (e.g. "irish-whiskey"), not "${text}".`);
  }
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The short name a Category, a Cocktail or a Section (#60) goes by in an address: the menu's anchors
 * (`mainmenu/#irish`, `mainmenu/#tarator`, `mainmenu/#spirits`) and the home page's links to them. Only lower-case
 * Latin letters, digits and single hyphens between them, so it can be written into a URL and an HTML id as it is.
 *
 * No two of a kind share one (the API answers 409 DUPLICATE_SLUG). That is a rule about many at once, which no one
 * Slug, Category or Cocktail can answer, so it isn't declared here: see refuseSlugHeldByAnother, which the services
 * ask.
 */
export class Slug {
  private readonly text: string;

  // Protected, not public: `parse` is the one way in, and a Section's slug (SectionSlug), which checks one thing more.
  protected constructor(text: string) {
    this.text = text;
  }

  /** Refuses with InvalidSlugError any text that isn't a slug. */
  static parse(text: string): Slug {
    if (!SLUG.test(text)) throw new InvalidSlugError(text);
    return new Slug(text);
  }

  equals(other: Slug): boolean {
    return this.text === other.text;
  }

  toString(): string {
    return this.text;
  }
}
