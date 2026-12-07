import { parseLook } from '../../domain/sections/look.ts';
import { SectionDescription } from '../../domain/sections/section-description.ts';
import { SectionSlug } from '../../domain/sections/section-slug.ts';
import { Section } from '../../domain/sections/section.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Position } from '../../domain/shared/position.ts';
import { restoring } from './restoring.ts';

/**
 * How a Section is kept in the `sections` collection (#60): one document per Section. As with every document, its shape
 * is a storage decision and the Section's is a domain one.
 */
export interface SectionDocument {
  /** The Section's own id: the domain makes it ('shots' for one the bar started from), so MongoDB doesn't need to. */
  readonly _id: string;
  readonly slug: string;
  readonly name: PlainLocalizedText;
  readonly description: PlainLocalizedText | null;
  readonly look: string;
  readonly position: number;
}

export function toSectionDocument(section: Section): SectionDocument {
  return {
    _id: section.id,
    slug: section.slug.toString(),
    name: section.name.toPlain(),
    description: section.description?.toPlain() ?? null,
    look: section.look,
    position: section.position.value,
  };
}

/**
 * The way back goes through the domain's own factories (see `restoring`), so a stored slug the menu page now uses, or a
 * description longer than 300 characters, is refused here as it would be in a request.
 */
export function toSection(document: SectionDocument): Section {
  return restoring('sections', document._id, () =>
    Section.restore({
      id: document._id,
      details: {
        slug: SectionSlug.parse(document.slug),
        name: LocalizedText.of(document.name),
        description: document.description === null ? null : SectionDescription.of(document.description),
        look: parseLook(document.look),
        position: Position.of(document.position),
      },
    }),
  );
}
