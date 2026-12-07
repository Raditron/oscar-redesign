import { z } from 'zod';
import { LOOKS, parseLook } from '../../../domain/sections/look.ts';
import { SectionDescription } from '../../../domain/sections/section-description.ts';
import type { SectionDetails } from '../../../domain/sections/section.ts';
import type { LocalizedText } from '../../../domain/shared/localized-text.ts';
import { localizedText, parsedText, position, sectionSlug, viaDomain } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  look: `Pick the look: ${LOOKS.join(' or ')}.`,
} as const;

/** A description as a Section holds one: at most 300 characters in each language (SectionDescription). */
const sectionDescription = (text: LocalizedText | null): SectionDescription | null =>
  text === null ? null : SectionDescription.of(text);

/**
 * The body of POST /admin/sections and PUT /admin/sections/:id (#60): a Section's slug, its name and description in
 * both languages, its look and its position. A move in the list is a PUT with the new position, as a Category's is.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`name.en`), and a body that
 * passes is turned into domain values here, at the edge. The slug (a SectionSlug: a Slug, and not one of the menu
 * page's own ids), the description (a SectionDescription: at most 300 characters) and the look are each made by the
 * domain, so each rule and its message are the domain's. A slug another Section has is not a bad value but a clash
 * with what is kept: the service refuses it (409 DUPLICATE_SLUG).
 *
 * Which field a problem is put on, for the admin panel: a description that is missing, or isn't `{ bg, en }` or null,
 * and one too long in either language, on `description`; one language missing or blank on `description.bg` or
 * `description.en`.
 */
export const SectionBody = z
  .object({
    slug: sectionSlug,
    name: localizedText('name'),
    // Null for none, never a missing field; both languages or neither.
    description: localizedText('description').nullable().transform(viaDomain(sectionDescription)),
    look: parsedText(MESSAGES.look, parseLook),
    position,
  })
  .transform((details): SectionDetails => details);
