import { parseAccentColour } from '../../domain/cocktails/accent-colour.ts';
import { parseBaseSpirit } from '../../domain/cocktails/base-spirit.ts';
import { Cocktail } from '../../domain/cocktails/cocktail.ts';
import { ImagePath } from '../../domain/cocktails/image-path.ts';
import { Volume } from '../../domain/cocktails/volume.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';
import { Position } from '../../domain/shared/position.ts';
import { Slug } from '../../domain/shared/slug.ts';
import { restoring } from './restoring.ts';

/**
 * How a Cocktail is kept in the `cocktails` collection: plain data that MongoDB can store. As with every document,
 * its shape is a storage decision (the unit in `volumeMl` and `priceCents`, the closed lists as text) and the
 * Cocktail's is a domain one; this file is where the two meet.
 */
export interface CocktailDocument {
  /** The Cocktail's own id: the domain makes it, so MongoDB doesn't need to. */
  readonly _id: string;
  readonly slug: string;
  readonly name: string;
  readonly slogan: PlainLocalizedText;
  readonly description: PlainLocalizedText;
  readonly ingredients: PlainLocalizedText;
  readonly imageAlt: PlainLocalizedText;
  readonly imagePath: string;
  readonly baseSpirit: string;
  readonly volumeMl: number;
  readonly priceCents: number;
  readonly accentColour: string;
  readonly featured: boolean;
  readonly hidden: boolean;
  readonly position: number;
}

export function toCocktailDocument(cocktail: Cocktail): CocktailDocument {
  return {
    _id: cocktail.id,
    slug: cocktail.slug.toString(),
    name: cocktail.name,
    slogan: cocktail.slogan.toPlain(),
    description: cocktail.description.toPlain(),
    ingredients: cocktail.ingredients.toPlain(),
    imageAlt: cocktail.imageAlt.toPlain(),
    imagePath: cocktail.imagePath.toString(),
    baseSpirit: cocktail.baseSpirit,
    volumeMl: cocktail.volume.millilitres,
    priceCents: cocktail.price.cents,
    accentColour: cocktail.accentColour,
    featured: cocktail.featured,
    hidden: cocktail.hidden,
    position: cocktail.position.value,
  };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toCocktail(document: CocktailDocument): Cocktail {
  return restoring('cocktails', document._id, () =>
    Cocktail.restore({
      id: document._id,
      details: {
        slug: Slug.parse(document.slug),
        name: document.name,
        slogan: LocalizedText.of(document.slogan),
        description: LocalizedText.of(document.description),
        ingredients: LocalizedText.of(document.ingredients),
        imageAlt: LocalizedText.of(document.imageAlt),
        imagePath: ImagePath.parse(document.imagePath),
        baseSpirit: parseBaseSpirit(document.baseSpirit),
        volume: Volume.ofMillilitres(document.volumeMl),
        price: Money.ofCents(document.priceCents),
        accentColour: parseAccentColour(document.accentColour),
        featured: document.featured,
        hidden: document.hidden,
        position: Position.of(document.position),
      },
    }),
  );
}
