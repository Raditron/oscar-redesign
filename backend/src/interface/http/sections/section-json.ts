import type { Look } from '../../../domain/sections/look.ts';
import type { Section } from '../../../domain/sections/section.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';

// How Sections look on the wire (#60). The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/**
 * A Section as guests get it, inside GET /public/categories (category-json.ts adds its Categories): what the menu page
 * draws it by. No position: the list's order is the position.
 */
export interface PublicSectionJson {
  readonly id: string;
  readonly slug: string;
  readonly look: Look;
  readonly name: PlainLocalizedText;
  /** null when it has none. */
  readonly description: PlainLocalizedText | null;
}

/** A Section as the admin panel gets it from /admin/sections, and sends it back: with its position. */
export interface AdminSectionJson extends PublicSectionJson {
  readonly position: number;
}

export function publicSectionJson(section: Section): PublicSectionJson {
  return {
    id: section.id,
    slug: section.slug.toString(),
    look: section.look,
    name: section.name.toPlain(),
    description: section.description?.toPlain() ?? null,
  };
}

export function adminSectionJson(section: Section): AdminSectionJson {
  return { ...publicSectionJson(section), position: section.position.value };
}
