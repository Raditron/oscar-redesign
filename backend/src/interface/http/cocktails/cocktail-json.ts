import type { Cocktail } from '../../../domain/cocktails/cocktail.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import { photoJson, type PhotoJson } from '../photos/photo-json.ts';

// How Cocktails look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/**
 * A Cocktail as guests get it from GET /public/cocktails: what the menu card or row and the carousel show, nothing of
 * the admin's.
 */
export interface PublicCocktailJson {
  /** Which Cocktail it is: what a happy hour's Discount override names it by (#65). */
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  /** A Signature cocktail (a photo card, and the one kind the carousel shows), or a Classic (a row of the classics list). */
  readonly signature: boolean;
  /** A Signature cocktail's; null for a Classic with none. */
  readonly slogan: PlainLocalizedText | null;
  readonly description: PlainLocalizedText | null;
  readonly ingredients: PlainLocalizedText;
  readonly baseSpirit: string;
  /** Whole millilitres. */
  readonly volumeMl: number;
  /** Whole euro cents. */
  readonly price: number;
  /** A Signature cocktail's; null for a Classic with none. */
  readonly accentColour: string | null;
  /** In the home page carousel: only ever a Signature cocktail. */
  readonly featured: boolean;
  /** A Signature cocktail's, always; null for a Classic. */
  readonly photo: PhotoJson | null;
}

/** A Cocktail as the admin panel gets it: with its id, whether it is hidden, and its position. */
export interface AdminCocktailJson extends PublicCocktailJson {
  readonly hidden: boolean;
  readonly position: number;
}

export function publicCocktailJson(cocktail: Cocktail): PublicCocktailJson {
  return {
    id: cocktail.id,
    slug: cocktail.slug.toString(),
    name: cocktail.name,
    signature: cocktail.signature,
    slogan: cocktail.slogan?.toPlain() ?? null,
    description: cocktail.description?.toPlain() ?? null,
    ingredients: cocktail.ingredients.toPlain(),
    baseSpirit: cocktail.baseSpirit,
    volumeMl: cocktail.volume.millilitres,
    price: cocktail.price.cents,
    accentColour: cocktail.accentColour,
    featured: cocktail.featured,
    photo: cocktail.photo === null ? null : photoJson(cocktail.photo),
  };
}

export function adminCocktailJson(cocktail: Cocktail): AdminCocktailJson {
  return { ...publicCocktailJson(cocktail), hidden: cocktail.hidden, position: cocktail.position.value };
}
