// Seam: the domain layer, without HTTP or a database. A Cocktail is one of the bar's signature cocktails: a name,
// its carousel slogan and description and its ingredients in both languages, a base spirit and an accent colour from
// fixed lists, a Volume, a price, whether it is featured or hidden, and a Photo or none. Its parts refuse what they
// can't be on their own (see their own tests); these check the whole, and its one rule across parts: a featured
// Cocktail has a photo.
import { describe, expect, it } from 'vitest';
import {
  BlankCocktailNameError,
  Cocktail,
  FeaturedWithoutPhotoError,
  NoPhotoError,
  type CocktailDetails,
} from '../../src/domain/cocktails/cocktail.ts';
import { Photo } from '../../src/domain/cocktails/photo.ts';
import { Volume } from '../../src/domain/cocktails/volume.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Money } from '../../src/domain/shared/money.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { Slug } from '../../src/domain/shared/slug.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

/** Tarator, as the menu shows it, not featured (a new Cocktail has no photo yet), changed as `changes` say. */
const tarator = (changes: Partial<CocktailDetails> = {}): CocktailDetails => ({
  slug: Slug.parse('tarator'),
  name: 'Tarator',
  slogan: LocalizedText.of({ bg: 'Тараторът е студена супа.', en: 'Tarator is a cold cucumber soup.' }),
  description: LocalizedText.of({
    bg: 'Нашият е в чаша: водка, Скинос, лимон и битер, с краставица, копър и пекан отгоре.',
    en: 'Ours comes in a glass: vodka, Skinos, lemon and bitters, topped with cucumber, dill and a pecan.',
  }),
  ingredients: LocalizedText.of({ bg: 'водка, Скинос, лимон, битер', en: 'vodka, Skinos, lemon, bitters' }),
  baseSpirit: 'vodka',
  volume: Volume.ofMillilitres(280),
  price: Money.ofCents(1000),
  accentColour: 'garden',
  featured: false,
  hidden: false,
  position: Position.of(1),
  ...changes,
});

const ALT = LocalizedText.of({ bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' });

/** A photo of Tarator, in the file named `file`. */
const photoIn = (file: string): Photo => Photo.of({ file, width: 1120, height: 1132, alt: ALT });

/** Tarator with its photo, featured: how the carousel shows it. */
function featuredTarator(): Cocktail {
  const cocktail = Cocktail.create(tarator());
  cocktail.setPhoto(photoIn('tarator.webp'));
  cocktail.edit(tarator({ featured: true }));
  return cocktail;
}

describe('Cocktail', () => {
  it('keeps every detail it is given', () => {
    const cocktail = Cocktail.create(tarator());

    expect(cocktail.slug.toString()).toBe('tarator');
    expect(cocktail.name).toBe('Tarator');
    expect(cocktail.slogan.en).toBe('Tarator is a cold cucumber soup.');
    expect(cocktail.description.bg).toBe('Нашият е в чаша: водка, Скинос, лимон и битер, с краставица, копър и пекан отгоре.');
    expect(cocktail.ingredients.en).toBe('vodka, Skinos, lemon, bitters');
    expect(cocktail.baseSpirit).toBe('vodka');
    expect(cocktail.volume.millilitres).toBe(280);
    expect(cocktail.price.cents).toBe(1000);
    expect(cocktail.accentColour).toBe('garden');
    expect(cocktail.featured).toBe(false);
    expect(cocktail.hidden).toBe(false);
    expect(cocktail.position.value).toBe(1);
  });

  it('gets an identity of its own, so two Cocktails with the same details are still two', () => {
    expect(Cocktail.create(tarator()).id).not.toBe(Cocktail.create(tarator()).id);
  });

  it('can be hidden', () => {
    expect(Cocktail.create(tarator({ hidden: true })).hidden).toBe(true);
  });

  it.each(['', '   '])('refuses a blank name (%j)', (name) => {
    expectRefusal(() => Cocktail.create(tarator({ name })), BlankCocktailNameError);
  });

  it('starts with no photo, so it refuses to be featured: the carousel shows a cocktail by its photo', () => {
    expect(Cocktail.create(tarator()).photo).toBeNull();
    expectRefusal(() => Cocktail.create(tarator({ featured: true })), FeaturedWithoutPhotoError);
  });

  describe('when edited', () => {
    it('stays the same Cocktail, with every detail replaced', () => {
      const cocktail = Cocktail.create(tarator());
      const id = cocktail.id;
      const slogan = LocalizedText.of({ bg: 'Супа за пиене.', en: 'Soup you drink.' });

      cocktail.edit(tarator({ slogan, price: Money.ofCents(1200), accentColour: 'champagne', hidden: true }));

      expect(cocktail.id).toBe(id);
      expect([cocktail.slogan.en, cocktail.price.cents, cocktail.accentColour, cocktail.hidden]).toEqual([
        'Soup you drink.',
        1200,
        'champagne',
        true,
      ]);
    });

    it('refuses what it refuses when created, and stays as it was', () => {
      const cocktail = Cocktail.create(tarator());

      expectRefusal(() => cocktail.edit(tarator({ name: ' ' })), BlankCocktailNameError);
      expect(cocktail.name).toBe('Tarator');
    });

    it('refuses to be featured while it has no photo, and stays as it was', () => {
      const cocktail = Cocktail.create(tarator());

      expectRefusal(() => cocktail.edit(tarator({ featured: true, price: Money.ofCents(1200) })), FeaturedWithoutPhotoError);
      expect([cocktail.featured, cocktail.price.cents]).toEqual([false, 1000]);
    });

    it('keeps its photo, which the details say nothing about', () => {
      const cocktail = featuredTarator();

      cocktail.edit(tarator({ featured: true, price: Money.ofCents(1200) }));

      expect(cocktail.photo?.file).toBe('tarator.webp');
    });
  });

  describe('its photo', () => {
    it('is given to it, and then it can be featured', () => {
      const cocktail = Cocktail.create(tarator());

      cocktail.setPhoto(photoIn('tarator.webp'));
      cocktail.edit(tarator({ featured: true }));

      expect([cocktail.photo?.file, cocktail.photo?.alt.en, cocktail.featured]).toEqual([
        'tarator.webp',
        'Tarator: vodka, Skinos, lemon, bitters',
        true,
      ]);
    });

    it('is replaced by a new one, even while it is featured', () => {
      const cocktail = featuredTarator();

      cocktail.setPhoto(photoIn('tarator-2.webp'));

      expect([cocktail.photo?.file, cocktail.featured]).toEqual(['tarator-2.webp', true]);
    });

    it('is described with other words, the file staying the same', () => {
      const cocktail = featuredTarator();

      cocktail.changePhotoAlt(LocalizedText.of({ bg: 'Зелен коктейл', en: 'A green cocktail' }));

      expect([cocktail.photo?.file, cocktail.photo?.alt.en]).toEqual(['tarator.webp', 'A green cocktail']);
    });

    it('is taken away, with its alt text, from a Cocktail that is not featured', () => {
      const cocktail = Cocktail.create(tarator());
      cocktail.setPhoto(photoIn('tarator.webp'));

      cocktail.removePhoto();

      expect(cocktail.photo).toBeNull();
    });

    it('is not taken away while the Cocktail is featured, and stays', () => {
      const cocktail = featuredTarator();

      expectRefusal(() => cocktail.removePhoto(), FeaturedWithoutPhotoError);
      expect(cocktail.photo?.file).toBe('tarator.webp');
    });

    it('can be neither described nor taken away when there is none', () => {
      const cocktail = Cocktail.create(tarator());

      expectRefusal(() => cocktail.changePhotoAlt(ALT), NoPhotoError);
      expectRefusal(() => cocktail.removePhoto(), NoPhotoError);
    });
  });

  describe('when loaded back', () => {
    it('keeps the id it has, every detail, and its photo', () => {
      const cocktail = Cocktail.restore({
        id: 'the-tarator',
        details: tarator({ featured: true }),
        photo: photoIn('tarator.webp'),
      });

      expect([cocktail.id, cocktail.name, cocktail.price.cents, cocktail.featured, cocktail.photo?.file]).toEqual([
        'the-tarator',
        'Tarator',
        1000,
        true,
        'tarator.webp',
      ]);
    });

    it('can have no photo', () => {
      expect(Cocktail.restore({ id: 'the-tarator', details: tarator(), photo: null }).photo).toBeNull();
    });

    it('refuses what it refuses when created: a Cocktail that breaks a rule is never loaded', () => {
      expectRefusal(
        () => Cocktail.restore({ id: 'the-tarator', details: tarator({ name: ' ' }), photo: null }),
        BlankCocktailNameError,
      );
      expectRefusal(
        () => Cocktail.restore({ id: 'the-tarator', details: tarator({ featured: true }), photo: null }),
        FeaturedWithoutPhotoError,
      );
    });
  });
});
