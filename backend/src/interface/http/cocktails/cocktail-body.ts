import { z } from 'zod';
import { parseAccentColour, ACCENT_COLOURS } from '../../../domain/cocktails/accent-colour.ts';
import { BASE_SPIRITS, parseBaseSpirit } from '../../../domain/cocktails/base-spirit.ts';
import type { CocktailDetails } from '../../../domain/cocktails/cocktail.ts';
import { Volume } from '../../../domain/cocktails/volume.ts';
import { localizedText, money, nonBlank, parsedText, position, slug, viaDomain } from '../body-fields.ts';
import { PHOTO_UPLOAD_FIELDS } from '../photos/photo-body.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  name: 'Enter the name: the same in both languages, e.g. Tarator.',
  signature: 'Enter true or false: whether it is a signature cocktail (true) or a classic one (false).',
  slogan: 'Enter the slogan in Bulgarian and in English: a signature cocktail’s slide shows it.',
  description: 'Enter the description in Bulgarian and in English: a signature cocktail’s slide shows it.',
  baseSpirit: `Enter the base spirit: ${BASE_SPIRITS.join(', ')}.`,
  volumeMl: 'Enter the volume in whole millilitres, e.g. 280.',
  price: 'Enter the price in whole euro cents (1000 for 10 €).',
  accentColour: `Enter the accent colour: ${ACCENT_COLOURS.join(', ')}.`,
  featured: 'Enter true or false: whether the cocktail is in the home page carousel.',
  hidden: 'Enter true or false: whether the cocktail is left off the public site.',
} as const;

/** What a Signature cocktail needs and a Classic doesn't: its slide's two lines, and the light its card is shown in. */
const SIGNATURE_ONLY = ['slogan', 'description', 'accentColour'] as const;

/**
 * A Cocktail's details as the admin panel sends them. A Classic may leave out, or send as null, what only a Signature
 * cocktail needs (SIGNATURE_ONLY); a Signature cocktail must send them.
 */
const DETAILS_FIELDS = {
  slug,
  name: nonBlank(MESSAGES.name),
  signature: z.boolean({ error: MESSAGES.signature }),
  slogan: localizedText('slogan').nullish(),
  description: localizedText('description').nullish(),
  ingredients: localizedText('ingredients'),
  baseSpirit: parsedText(MESSAGES.baseSpirit, parseBaseSpirit),
  // Whole millilitres on the wire, a Volume in the domain: the unit is in the name.
  volumeMl: z.number({ error: MESSAGES.volumeMl }).transform(viaDomain(Volume.ofMillilitres)),
  price: money(MESSAGES.price),
  accentColour: parsedText(MESSAGES.accentColour, parseAccentColour).nullish(),
  featured: z.boolean({ error: MESSAGES.featured }),
  hidden: z.boolean({ error: MESSAGES.hidden }),
  position,
};

/**
 * The details checked as one, field by field: a Signature cocktail without a SIGNATURE_ONLY field is that field's
 * problem. The check runs even when other fields have problems of their own, so one 400 lists them all; it reads only
 * the kind and those fields, which it only asks to be there.
 */
function checked<Shape extends typeof DETAILS_FIELDS>(shape: Shape): z.ZodObject<Shape> {
  return SIGNATURE_ONLY.reduce(
    (schema, field) =>
      schema.refine((body: Record<string, unknown>) => !(body.signature === true && body[field] == null), {
        path: [field],
        message: MESSAGES[field],
        when: ({ value }) => typeof value === 'object' && value !== null,
      }),
    z.object(shape),
  );
}

type DetailsOnTheWire = z.output<z.ZodObject<typeof DETAILS_FIELDS>>;

/** The details as the domain takes them: the volume as a Volume, and what a Classic left out as null. */
const toDetails = ({ volumeMl, slogan, description, accentColour, ...rest }: DetailsOnTheWire): CocktailDetails => ({
  ...rest,
  slogan: slogan ?? null,
  description: description ?? null,
  accentColour: accentColour ?? null,
  volume: volumeMl,
});

/**
 * The body of POST /admin/cocktails and PUT /admin/cocktails/:id, sent as JSON: a Cocktail's details, with no photo,
 * handed over as the use case takes them (`{ details, photo: null }`).
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`slogan.bg`), and a body that
 * passes is turned into domain values here, at the edge. The closed lists (base spirit, accent colour), the slug, the
 * volume, the price and the position are parsed by their own domain code, so the rule and its message are the
 * domain's. The name is a plain text, so only its blankness is written here, as the Cocktail checks it. Whether the
 * details go with a photo (a Signature cocktail's always do, a Classic's never) is the Cocktail's rule, not the body's.
 */
export const CocktailBody = checked(DETAILS_FIELDS).transform((details) => ({ details: toDetails(details), photo: null }));

/**
 * The same two routes' body sent as a form upload, as readDetailsUpload hands it over: the details, and a photo with
 * its alt text (photos/photo-body.ts), all checked at once, by the same field names as JSON, so one 400 names every problem.
 */
export const CocktailUploadBody = checked({ ...DETAILS_FIELDS, ...PHOTO_UPLOAD_FIELDS }).transform(({ file, alt, ...details }) => ({
  details: toDetails(details),
  photo: { bytes: file, alt },
}));
