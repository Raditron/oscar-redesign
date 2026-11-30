import { parseAccentColour } from '../../domain/cocktails/accent-colour.ts';
import { parseBaseSpirit } from '../../domain/cocktails/base-spirit.ts';
import { Cocktail } from '../../domain/cocktails/cocktail.ts';
import { Photo } from '../../domain/cocktails/photo.ts';
import { Volume } from '../../domain/cocktails/volume.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';
import { Position } from '../../domain/shared/position.ts';
import { Slug } from '../../domain/shared/slug.ts';
import { restoring } from './restoring.ts';

/** A Cocktail's Photo as it is kept, inside the Cocktail's document. The file itself is in the photos folder. */
export interface PhotoDocument {
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly alt: PlainLocalizedText;
}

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
  /**
   * Left out by a document saved before Classic cocktails existed (#45), when every Cocktail was a Signature one: it
   * reads as one (and, with no photo, is refused like any document that breaks a rule).
   */
  readonly signature?: boolean;
  /** null for a Classic with none, as are the description and the accent colour. */
  readonly slogan: PlainLocalizedText | null;
  readonly description: PlainLocalizedText | null;
  readonly ingredients: PlainLocalizedText;
  readonly baseSpirit: string;
  readonly volumeMl: number;
  readonly priceCents: number;
  readonly accentColour: string | null;
  readonly featured: boolean;
  readonly hidden: boolean;
  readonly position: number;
  /**
   * null when it has no photo. A document saved before photos were uploaded has `imagePath` and `imageAlt` instead,
   * and no `photo`: it reads as having none (so, as a Signature cocktail without its photo, it is refused like any
   * document that breaks a rule).
   */
  readonly photo?: PhotoDocument | null;
}

export function toCocktailDocument(cocktail: Cocktail): CocktailDocument {
  return {
    _id: cocktail.id,
    slug: cocktail.slug.toString(),
    name: cocktail.name,
    signature: cocktail.signature,
    slogan: cocktail.slogan?.toPlain() ?? null,
    description: cocktail.description?.toPlain() ?? null,
    ingredients: cocktail.ingredients.toPlain(),
    baseSpirit: cocktail.baseSpirit,
    volumeMl: cocktail.volume.millilitres,
    priceCents: cocktail.price.cents,
    accentColour: cocktail.accentColour,
    featured: cocktail.featured,
    hidden: cocktail.hidden,
    position: cocktail.position.value,
    photo: cocktail.photo === null ? null : toPhotoDocument(cocktail.photo),
  };
}

function toPhotoDocument(photo: Photo): PhotoDocument {
  return { file: photo.file, width: photo.width, height: photo.height, alt: photo.alt.toPlain() };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toCocktail(document: CocktailDocument): Cocktail {
  return restoring('cocktails', document._id, () =>
    Cocktail.restore({
      id: document._id,
      details: {
        slug: Slug.parse(document.slug),
        name: document.name,
        signature: document.signature ?? true,
        slogan: optional(document.slogan, LocalizedText.of),
        description: optional(document.description, LocalizedText.of),
        ingredients: LocalizedText.of(document.ingredients),
        baseSpirit: parseBaseSpirit(document.baseSpirit),
        volume: Volume.ofMillilitres(document.volumeMl),
        price: Money.ofCents(document.priceCents),
        accentColour: optional(document.accentColour, parseAccentColour),
        featured: document.featured,
        hidden: document.hidden,
        position: Position.of(document.position),
      },
      photo: toPhoto(document.photo ?? null),
    }),
  );
}

/** A part only a Signature cocktail needs, read back: null (or left out) for none, else made through the domain. */
function optional<Stored, Value>(stored: Stored | null | undefined, make: (stored: Stored) => Value): Value | null {
  return stored === null || stored === undefined ? null : make(stored);
}

function toPhoto(document: PhotoDocument | null): Photo | null {
  if (document === null) return null;
  return Photo.of({ file: document.file, width: document.width, height: document.height, alt: LocalizedText.of(document.alt) });
}
