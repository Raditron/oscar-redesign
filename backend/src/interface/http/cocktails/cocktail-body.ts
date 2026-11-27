import { z } from 'zod';
import { parseAccentColour, ACCENT_COLOURS } from '../../../domain/cocktails/accent-colour.ts';
import { BASE_SPIRITS, parseBaseSpirit } from '../../../domain/cocktails/base-spirit.ts';
import type { CocktailDetails } from '../../../domain/cocktails/cocktail.ts';
import { Volume } from '../../../domain/cocktails/volume.ts';
import { localizedText, money, nonBlank, parsedText, position, slug, viaDomain } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  name: 'Enter the name: the same in both languages, e.g. Tarator.',
  baseSpirit: `Enter the base spirit: ${BASE_SPIRITS.join(', ')}.`,
  volumeMl: 'Enter the volume in whole millilitres, e.g. 280.',
  price: 'Enter the price in whole euro cents (1000 for 10 €).',
  accentColour: `Enter the accent colour: ${ACCENT_COLOURS.join(', ')}.`,
  featured: 'Enter true or false: whether the cocktail is in the home page carousel.',
  hidden: 'Enter true or false: whether the cocktail is left off the public site.',
} as const;

/**
 * The body of POST /admin/cocktails and PUT /admin/cocktails/:id: a Cocktail's details as the admin panel sends them.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`slogan.bg`), and a body that
 * passes is turned into domain values here, at the edge. The closed lists (base spirit, accent colour), the slug, the
 * volume, the price and the position are parsed by their own domain code, so the rule and its message are the
 * domain's. The name is a plain text, so only its blankness is written here, as the Cocktail checks it. The carousel's
 * slogan and description are required: any Cocktail can be featured once it has a photo.
 *
 * The photo isn't here: it is a file, uploaded on its own route once the Cocktail exists (photo-upload.ts reads it,
 * photo-body.ts checks it).
 */
export const CocktailBody = z
  .object({
    slug,
    name: nonBlank(MESSAGES.name),
    slogan: localizedText('slogan'),
    description: localizedText('description'),
    ingredients: localizedText('ingredients'),
    baseSpirit: parsedText(MESSAGES.baseSpirit, parseBaseSpirit),
    // Whole millilitres on the wire, a Volume in the domain: the unit is in the name.
    volumeMl: z.number({ error: MESSAGES.volumeMl }).transform(viaDomain(Volume.ofMillilitres)),
    price: money(MESSAGES.price),
    accentColour: parsedText(MESSAGES.accentColour, parseAccentColour),
    featured: z.boolean({ error: MESSAGES.featured }),
    hidden: z.boolean({ error: MESSAGES.hidden }),
    position,
  })
  .transform(({ volumeMl, ...rest }): CocktailDetails => ({ ...rest, volume: volumeMl }));
