// Seam: the domain layer, without HTTP or a database. A Cocktail is a Signature cocktail (Oscar's own: a photo card on
// the menu, with a slogan, a description and an accent colour, and the one kind the home page carousel can show) or a
// Classic cocktail (every bar's: one row of the menu's classics list, with no photo). Either has a name, ingredients in
// both languages, a base spirit (the id of one on the Admin's list, #58), a Volume, a price, and whether it is hidden. Its parts refuse what
// they can't be on their own (see their own tests); these check the whole, and its rules across parts: a Signature
// cocktail always has a photo and the words its card and slide show, and a Classic has no photo and is never featured.
import { describe, expect, it } from 'vitest';
import {
  BlankBaseSpiritError,
  BlankCocktailNameError,
  ClassicFeaturedError,
  ClassicWithPhotoError,
  Cocktail,
  IncompleteSignatureError,
  NoPhotoError,
  SignatureWithoutPhotoError,
  type CocktailDetails,
} from '../../src/domain/cocktails/cocktail.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import { Volume } from '../../src/domain/cocktails/volume.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Money } from '../../src/domain/shared/money.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { Slug } from '../../src/domain/shared/slug.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

/** Tarator, a Signature cocktail, as the menu shows it, not featured, changed as `changes` say. */
const tarator = (changes: Partial<CocktailDetails> = {}): CocktailDetails => ({
  slug: Slug.parse('tarator'),
  name: 'Tarator',
  signature: true,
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

/** A Negroni, a Classic cocktail: no slogan, description or accent colour, never featured. */
const negroni = (changes: Partial<CocktailDetails> = {}): CocktailDetails => ({
  slug: Slug.parse('negroni'),
  name: 'Negroni',
  signature: false,
  slogan: null,
  description: null,
  ingredients: LocalizedText.of({ bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' }),
  baseSpirit: 'gin',
  volume: Volume.ofMillilitres(120),
  price: Money.ofCents(900),
  accentColour: null,
  featured: false,
  hidden: false,
  position: Position.of(1),
  ...changes,
});

const ALT = LocalizedText.of({ bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' });

/** A photo of Tarator, in the file named `file`. */
const photoIn = (file: string): Photo => Photo.of({ file, width: 1120, height: 1132, alt: ALT });

/** Tarator with its photo, as a new Signature cocktail comes. */
const newTarator = (changes: Partial<CocktailDetails> = {}): Cocktail =>
  Cocktail.create({ details: tarator(changes), photo: photoIn('tarator.webp') });

/** A Negroni, as a new Classic cocktail comes: with no photo. */
const newNegroni = (changes: Partial<CocktailDetails> = {}): Cocktail => Cocktail.create({ details: negroni(changes), photo: null });

describe('a Signature cocktail', () => {
  it('keeps every detail it is given, and its photo', () => {
    const cocktail = newTarator();

    expect(cocktail.slug.toString()).toBe('tarator');
    expect(cocktail.name).toBe('Tarator');
    expect(cocktail.signature).toBe(true);
    expect(cocktail.slogan?.en).toBe('Tarator is a cold cucumber soup.');
    expect(cocktail.description?.bg).toBe('Нашият е в чаша: водка, Скинос, лимон и битер, с краставица, копър и пекан отгоре.');
    expect(cocktail.ingredients.en).toBe('vodka, Skinos, lemon, bitters');
    expect(cocktail.baseSpirit).toBe('vodka');
    expect(cocktail.volume.millilitres).toBe(280);
    expect(cocktail.price.cents).toBe(1000);
    expect(cocktail.accentColour).toBe('garden');
    expect(cocktail.featured).toBe(false);
    expect(cocktail.hidden).toBe(false);
    expect(cocktail.position.value).toBe(1);
    expect(cocktail.photo?.file).toBe('tarator.webp');
  });

  it('gets an identity of its own, so two Cocktails with the same details are still two', () => {
    expect(newTarator().id).not.toBe(newTarator().id);
  });

  it('can be featured, and hidden', () => {
    expect([newTarator({ featured: true }).featured, newTarator({ hidden: true }).hidden]).toEqual([true, true]);
  });

  it.each(['', '   '])('refuses a blank name (%j)', (name) => {
    expectRefusal(() => newTarator({ name }), BlankCocktailNameError);
  });

  it.each(['', '   '])('refuses a blank base spirit (%j): it names one on the list', (baseSpirit) => {
    expectRefusal(() => newTarator({ baseSpirit }), BlankBaseSpiritError);
  });

  it('refuses to come without a photo: its menu card and its slide show it by its photo', () => {
    expectRefusal(() => Cocktail.create({ details: tarator(), photo: null }), SignatureWithoutPhotoError);
  });

  it.each(['slogan', 'description', 'accentColour'] as const)('refuses to come without its %s, which its card or slide shows', (part) => {
    expectRefusal(() => newTarator({ [part]: null }), IncompleteSignatureError);
  });

  describe('when edited', () => {
    it('stays the same Cocktail, with every detail replaced, and keeps its photo', () => {
      const cocktail = newTarator();
      const id = cocktail.id;
      const slogan = LocalizedText.of({ bg: 'Супа за пиене.', en: 'Soup you drink.' });

      cocktail.edit({ details: tarator({ slogan, price: Money.ofCents(1200), accentColour: 'champagne', featured: true, hidden: true }) });

      expect(cocktail.id).toBe(id);
      expect([cocktail.slogan?.en, cocktail.price.cents, cocktail.accentColour, cocktail.featured, cocktail.hidden]).toEqual([
        'Soup you drink.',
        1200,
        'champagne',
        true,
        true,
      ]);
      expect(cocktail.photo?.file).toBe('tarator.webp');
    });

    it('takes a new photo given with the details, in place of the one it had', () => {
      const cocktail = newTarator();

      cocktail.edit({ details: tarator({ price: Money.ofCents(1200) }), photo: photoIn('tarator-2.webp') });

      expect([cocktail.photo?.file, cocktail.price.cents]).toEqual(['tarator-2.webp', 1200]);
    });

    it('refuses what it refuses when created, and stays as it was', () => {
      const cocktail = newTarator();

      expectRefusal(() => cocktail.edit({ details: tarator({ name: ' ', price: Money.ofCents(1200) }) }), BlankCocktailNameError);
      expectRefusal(() => cocktail.edit({ details: tarator({ slogan: null, price: Money.ofCents(1200) }) }), IncompleteSignatureError);
      expect([cocktail.name, cocktail.slogan?.en, cocktail.price.cents]).toEqual(['Tarator', 'Tarator is a cold cucumber soup.', 1000]);
    });

    it('made a Classic, lets its photo go and is no longer featured: a Classic has neither', () => {
      const cocktail = newTarator({ featured: true });

      cocktail.edit({ details: negroni({ name: 'Tarator' }) });

      expect([cocktail.signature, cocktail.photo, cocktail.featured]).toEqual([false, null, false]);
    });
  });

  describe('its photo', () => {
    it('is replaced by a new one, even while it is featured', () => {
      const cocktail = newTarator({ featured: true });

      cocktail.setPhoto(photoIn('tarator-2.webp'));

      expect([cocktail.photo?.file, cocktail.featured]).toEqual(['tarator-2.webp', true]);
    });

    it('is described with other words, the file staying the same', () => {
      const cocktail = newTarator();

      cocktail.changePhotoAlt(LocalizedText.of({ bg: 'Зелен коктейл', en: 'A green cocktail' }));

      expect([cocktail.photo?.file, cocktail.photo?.alt.en]).toEqual(['tarator.webp', 'A green cocktail']);
    });

    it('is never taken away, and stays', () => {
      const cocktail = newTarator();

      expectRefusal(() => cocktail.removePhoto(), SignatureWithoutPhotoError);
      expect(cocktail.photo?.file).toBe('tarator.webp');
    });
  });
});

describe('a Classic cocktail', () => {
  it('keeps every detail it is given, with no photo, slogan, description or accent colour', () => {
    const cocktail = newNegroni();

    expect([cocktail.name, cocktail.signature, cocktail.ingredients.en, cocktail.baseSpirit, cocktail.volume.millilitres]).toEqual([
      'Negroni',
      false,
      'gin, Campari, red vermouth',
      'gin',
      120,
    ]);
    expect([cocktail.price.cents, cocktail.hidden, cocktail.position.value]).toEqual([900, false, 1]);
    expect([cocktail.photo, cocktail.slogan, cocktail.description, cocktail.accentColour, cocktail.featured]).toEqual([
      null,
      null,
      null,
      null,
      false,
    ]);
  });

  it('refuses to come with a photo: it is one row of the classics list, which shows none', () => {
    expectRefusal(() => Cocktail.create({ details: negroni(), photo: photoIn('negroni.webp') }), ClassicWithPhotoError);
  });

  it('refuses to be featured: only a Signature cocktail is in the home page carousel', () => {
    expectRefusal(() => newNegroni({ featured: true }), ClassicFeaturedError);
  });

  it.each(['', '   '])('refuses a blank name (%j)', (name) => {
    expectRefusal(() => newNegroni({ name }), BlankCocktailNameError);
  });

  describe('when edited', () => {
    it('refuses to be featured, and stays as it was', () => {
      const cocktail = newNegroni();

      expectRefusal(() => cocktail.edit({ details: negroni({ featured: true, price: Money.ofCents(1000) }) }), ClassicFeaturedError);
      expect([cocktail.featured, cocktail.price.cents]).toEqual([false, 900]);
    });

    it('refuses a photo given with the details, and stays as it was', () => {
      const cocktail = newNegroni();

      expectRefusal(() => cocktail.edit({ details: negroni(), photo: photoIn('negroni.webp') }), ClassicWithPhotoError);
      expect(cocktail.photo).toBeNull();
    });

    it('made a Signature cocktail, takes the photo given with it', () => {
      const cocktail = newNegroni();

      cocktail.edit({ details: tarator({ name: 'Negroni', featured: true }), photo: photoIn('negroni.webp') });

      expect([cocktail.signature, cocktail.photo?.file, cocktail.featured, cocktail.slogan?.en]).toEqual([
        true,
        'negroni.webp',
        true,
        'Tarator is a cold cucumber soup.',
      ]);
    });

    it('made a Signature cocktail with no photo, is refused, and stays a Classic', () => {
      const cocktail = newNegroni();

      expectRefusal(() => cocktail.edit({ details: tarator({ name: 'Negroni' }) }), SignatureWithoutPhotoError);
      expect([cocktail.signature, cocktail.slogan]).toEqual([false, null]);
    });
  });

  describe('its photo', () => {
    it('is never given to it', () => {
      const cocktail = newNegroni();

      expectRefusal(() => cocktail.setPhoto(photoIn('negroni.webp')), ClassicWithPhotoError);
      expect(cocktail.photo).toBeNull();
    });

    it('can be neither described nor taken away: there is none', () => {
      const cocktail = newNegroni();

      expectRefusal(() => cocktail.changePhotoAlt(ALT), NoPhotoError);
      expectRefusal(() => cocktail.removePhoto(), NoPhotoError);
    });
  });
});

describe('a Cocktail loaded back', () => {
  it('keeps the id it has, every detail, and its photo', () => {
    const cocktail = Cocktail.restore({ id: 'the-tarator', details: tarator({ featured: true }), photo: photoIn('tarator.webp') });

    expect([cocktail.id, cocktail.name, cocktail.price.cents, cocktail.featured, cocktail.photo?.file]).toEqual([
      'the-tarator',
      'Tarator',
      1000,
      true,
      'tarator.webp',
    ]);
  });

  it('can be a Classic, with no photo', () => {
    expect(Cocktail.restore({ id: 'the-negroni', details: negroni(), photo: null }).signature).toBe(false);
  });

  it('refuses what it refuses when created: a Cocktail that breaks a rule is never loaded', () => {
    const restore = (details: CocktailDetails, photo: Photo | null) => () => Cocktail.restore({ id: 'some-cocktail', details, photo });

    expectRefusal(restore(tarator({ name: ' ' }), photoIn('tarator.webp')), BlankCocktailNameError);
    expectRefusal(restore(tarator({ baseSpirit: '' }), photoIn('tarator.webp')), BlankBaseSpiritError);
    expectRefusal(restore(tarator(), null), SignatureWithoutPhotoError);
    expectRefusal(restore(tarator({ description: null }), photoIn('tarator.webp')), IncompleteSignatureError);
    expectRefusal(restore(negroni(), photoIn('negroni.webp')), ClassicWithPhotoError);
    expectRefusal(restore(negroni({ featured: true }), null), ClassicFeaturedError);
  });
});
