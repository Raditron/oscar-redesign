import { DomainError } from './domain-error.ts';
import type { Slug } from './slug.ts';

/** A slug that another of its kind already has. */
export class DuplicateSlugError extends DomainError {
  override readonly name = 'DuplicateSlugError';

  constructor(slug: Slug) {
    super(`Another one already has the slug "${slug.toString()}". No two share a slug: choose another.`);
  }
}

/**
 * The rule "no two Categories share a Slug, no two Cocktails, and no two Sections (#60)": one that no single one of
 * them can answer, since it is about all of them of its kind. (A Section and a Category may share one: see #60.) The
 * service that saves one asks its repository who already has the slug, and hands the answer here, with the id of the
 * one being saved (a new one has its id already): a slug held by that one itself is its own, and is kept. Refuses,
 * with DuplicateSlugError, a slug held by another.
 */
export function refuseSlugHeldByAnother(holder: { readonly id: string; readonly slug: Slug } | undefined, ownId: string): void {
  if (holder !== undefined && holder.id !== ownId) throw new DuplicateSlugError(holder.slug);
}
