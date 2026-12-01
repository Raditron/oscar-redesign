import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import type { SpecialNight } from '../../../domain/special-nights/special-night.ts';
import { photoJson, type PhotoJson } from '../photos/photo-json.ts';

// How Special nights look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself. (#48 adds the menu; #49 says which night is on, apart from the nights themselves.)

/** A Special night as the admin panel gets it. */
export interface AdminSpecialNightJson {
  readonly id: string;
  readonly title: PlainLocalizedText;
  /** null when it has none. */
  readonly shortText: PlainLocalizedText | null;
  /** Always there: a Special night never is without its Banner. */
  readonly banner: PhotoJson;
}

export function adminSpecialNightJson(night: SpecialNight): AdminSpecialNightJson {
  return {
    id: night.id,
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    banner: photoJson(night.banner),
  };
}
