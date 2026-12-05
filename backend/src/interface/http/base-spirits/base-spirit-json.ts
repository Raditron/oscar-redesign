import type { BaseSpirit } from '../../../domain/base-spirits/base-spirit.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';

// How Base spirits look on the wire (#58). The HTTP layer decides this, not the domain: a domain object never
// serialises itself, so its fields can change without changing the API, and the API can change without touching the
// domain.

/**
 * A Base spirit as guests get it from GET /public/base-spirits: what the menu's filter chip shows, and the id a
 * Cocktail's `baseSpirit` names. No position: the list's order is the position.
 */
export interface PublicBaseSpiritJson {
  readonly id: string;
  readonly name: PlainLocalizedText;
}

/** A Base spirit as the admin panel gets it: with its position. */
export interface AdminBaseSpiritJson extends PublicBaseSpiritJson {
  readonly position: number;
}

export function publicBaseSpiritJson(spirit: BaseSpirit): PublicBaseSpiritJson {
  return { id: spirit.id, name: spirit.name.toPlain() };
}

export function adminBaseSpiritJson(spirit: BaseSpirit): AdminBaseSpiritJson {
  return { ...publicBaseSpiritJson(spirit), position: spirit.position.value };
}
