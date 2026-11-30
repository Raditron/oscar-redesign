import type { Cocktail } from '../../../domain/cocktails/cocktail.ts';
import type { Photo } from '../../../domain/cocktails/photo.ts';
import type { PlainLocalizedText } from '../../../domain/shared/localized-text.ts';
import { PHOTOS_PATH } from '../photos/photos-router.ts';

// How Cocktails look on the wire. The HTTP layer decides this, not the domain: a domain object never serialises
// itself, so its fields can change without changing the API, and the API can change without touching the domain.

/** A Cocktail's photo, as the site puts it in an <img>. */
export interface PhotoJson {
  /**
   * Where the backend serves the file, from its own root: "photos/3f2a9c….webp". The site puts the backend's address
   * in front. It is a path, not a full address, because behind a host's proxy the backend can't be sure of its own.
   */
  readonly path: string;
  /** In pixels, for the <img>'s width and height, so the page keeps the photo's space before the file arrives. */
  readonly width: number;
  readonly height: number;
  /** What the photo shows, for guests who can't see it. */
  readonly alt: PlainLocalizedText;
}

/**
 * A Cocktail as guests get it from GET /public/cocktails: what the menu card or row and the carousel show, nothing of
 * the admin's.
 */
export interface PublicCocktailJson {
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
  readonly id: string;
  readonly hidden: boolean;
  readonly position: number;
}

export function publicCocktailJson(cocktail: Cocktail): PublicCocktailJson {
  return {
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
  return { id: cocktail.id, ...publicCocktailJson(cocktail), hidden: cocktail.hidden, position: cocktail.position.value };
}

function photoJson(photo: Photo): PhotoJson {
  return { path: `${PHOTOS_PATH}/${photo.file}`, width: photo.width, height: photo.height, alt: photo.alt.toPlain() };
}
