import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { SpecialNight } from '../../domain/special-nights/special-night.ts';
import { toPhoto, toPhotoDocument, type PhotoDocument } from './photo-document.ts';
import { restoring } from './restoring.ts';

/**
 * How a Special night is kept in the `specialNights` collection: plain data that MongoDB can store. Whether a night is
 * on (#49) is not kept here: one pointer of its own names the night that is.
 */
export interface SpecialNightDocument {
  /** The Special night's own id: the domain makes it, so MongoDB doesn't need to. */
  readonly _id: string;
  readonly title: PlainLocalizedText;
  /** null when it has none. */
  readonly shortText: PlainLocalizedText | null;
  readonly banner: PhotoDocument;
}

export function toSpecialNightDocument(night: SpecialNight): SpecialNightDocument {
  return {
    _id: night.id,
    title: night.title.toPlain(),
    shortText: night.shortText?.toPlain() ?? null,
    banner: toPhotoDocument(night.banner),
  };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toSpecialNight(document: SpecialNightDocument): SpecialNight {
  return restoring('specialNights', document._id, () =>
    SpecialNight.restore({
      id: document._id,
      details: {
        title: LocalizedText.of(document.title),
        shortText: document.shortText === null ? null : LocalizedText.of(document.shortText),
      },
      banner: toPhoto(document.banner),
    }),
  );
}
