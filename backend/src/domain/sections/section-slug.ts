import { DomainError } from '../shared/domain-error.ts';
import { Slug } from '../shared/slug.ts';
import { isReservedPageId } from './reserved-page-ids.ts';

/** A Section's slug that the menu page already uses for a part of its own. */
export class ReservedSlugError extends DomainError {
  override readonly name = 'ReservedSlugError';

  constructor(slug: Slug) {
    super(`The menu page uses "${slug.toString()}" for a part of its own: choose another slug for the section.`);
  }
}

/**
 * A Section's slug: a Slug that the menu page doesn't use for a part of its own (reserved-page-ids.ts). The page writes
 * it as the Section's id (`/mainmenu/#nuts`), so it must not be one of the page's ids.
 *
 * Checked once, as it is parsed, so a Section that holds one doesn't check it again. It is a Slug, so whatever takes a
 * Slug (a lookup, the rule that no two share one) takes it too.
 */
export class SectionSlug extends Slug {
  // Type only, never set: a plain Slug lacks it, so one that may be reserved can't be passed as a SectionSlug.
  private declare readonly notReserved: true;

  private constructor(text: string) {
    super(text);
  }

  /** Refuses with InvalidSlugError text that isn't a Slug, and with ReservedSlugError one the page uses. */
  static override parse(text: string): SectionSlug {
    const slug = Slug.parse(text);
    if (isReservedPageId(slug.toString())) throw new ReservedSlugError(slug);
    return new SectionSlug(slug.toString());
  }
}
