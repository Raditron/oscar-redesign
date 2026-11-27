import type { Cocktail } from '../../../domain/cocktails/cocktail.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';

// How Cocktails look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/** A Cocktail as guests get it from GET /public/cocktails: what the menu card and the carousel show, nothing of the admin's. */
export interface PublicCocktailJson {
  readonly slug: string;
  readonly name: string;
  readonly slogan: PlainLocalizedText;
  readonly description: PlainLocalizedText;
  readonly ingredients: PlainLocalizedText;
  readonly imageAlt: PlainLocalizedText;
  /** The path of the photo, from the site's root: "assets/img/cocktails/taratorw.webp". */
  readonly imagePath: string;
  readonly baseSpirit: string;
  /** Whole millilitres. */
  readonly volumeMl: number;
  /** Whole euro cents. */
  readonly price: number;
  readonly accentColour: string;
  /** In the home page carousel. */
  readonly featured: boolean;
}

/** A Cocktail as the admin panel gets it: with its id, whether it is hidden, and its position. */
export interface AdminCocktailJson extends PublicCocktailJson {
  readonly id: string;
  readonly hidden: boolean;
  readonly position: number;
}

export function publicCocktailJson(cocktail: Cocktail): PublicCocktailJson {
  return {
    slug: cocktail.slug.toString(),
    name: cocktail.name,
    slogan: cocktail.slogan.toPlain(),
    description: cocktail.description.toPlain(),
    ingredients: cocktail.ingredients.toPlain(),
    imageAlt: cocktail.imageAlt.toPlain(),
    imagePath: cocktail.imagePath.toString(),
    baseSpirit: cocktail.baseSpirit,
    volumeMl: cocktail.volume.millilitres,
    price: cocktail.price.cents,
    accentColour: cocktail.accentColour,
    featured: cocktail.featured,
  };
}

export function adminCocktailJson(cocktail: Cocktail): AdminCocktailJson {
  return { id: cocktail.id, ...publicCocktailJson(cocktail), hidden: cocktail.hidden, position: cocktail.position.value };
}
