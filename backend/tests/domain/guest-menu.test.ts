// Seam: the domain layer, without HTTP or a database. A Special night's menu as guests will see it (#48; the menu page
// shows it from #49): in the fixed order of its four parts (the night's Own groups, then the picked Signature cocktails,
// the picked Classic cocktails and the picked Categories), each part in the Admin's order. Picks show as they are on
// the regular menu now, live, a picked Cocktail at its Night price when it has one; what is hidden there, or gone, is
// left out.
import { describe, expect, it } from 'vitest';
import { Category, type MenuItemDetails } from '../../src/domain/categories/category.ts';
import { Cocktail, type CocktailDetails } from '../../src/domain/cocktails/cocktail.ts';
import { Volume } from '../../src/domain/cocktails/volume.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Money } from '../../src/domain/shared/money.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { Slug } from '../../src/domain/shared/slug.ts';
import { guestMenuOf, type GuestMenu } from '../../src/domain/special-nights/guest-menu.ts';
import type { SpecialNightMenuDetails, OwnGroupDetails, Pick } from '../../src/domain/special-nights/special-night-menu.ts';
import { SpecialNight } from '../../src/domain/special-nights/special-night.ts';

const text = (en: string) => LocalizedText.of({ bg: en, en });

/** A Cocktail named `name`, a Signature one unless `signature` is false, at `price` cents, changed as `changes` say. */
function cocktail(name: string, { signature = true, price = 1000, ...changes }: Partial<Omit<CocktailDetails, 'price'>> & { price?: number } = {}): Cocktail {
  const details: CocktailDetails = {
    slug: Slug.parse(name.toLowerCase()),
    name,
    signature,
    slogan: signature ? text(`${name}, slogan`) : null,
    description: signature ? text(`${name}, description`) : null,
    ingredients: text('vodka, lemon'),
    baseSpirit: 'vodka',
    volume: Volume.ofMillilitres(signature ? 280 : 120),
    price: Money.ofCents(price),
    accentColour: signature ? 'garden' : null,
    featured: false,
    hidden: false,
    position: Position.of(1),
    ...changes,
  };
  const photo = signature ? Photo.of({ file: `${details.slug}.webp`, width: 1120, height: 1120, alt: text(name) }) : null;
  return Cocktail.create({ details, photo });
}

/** A Cocktail's details as they are now, as its form sends them back to change it. */
const detailsOf = (c: Cocktail): CocktailDetails => ({
  slug: c.slug,
  name: c.name,
  signature: c.signature,
  slogan: c.slogan,
  description: c.description,
  ingredients: c.ingredients,
  baseSpirit: c.baseSpirit,
  volume: c.volume,
  price: c.price,
  accentColour: c.accentColour,
  featured: c.featured,
  hidden: c.hidden,
  position: c.position,
});

/** A MenuItem to give, new, named `name`, shown unless hidden. */
const item = (name: string, hidden = false): MenuItemDetails => ({ id: null, name: text(name), note: null, price: Money.ofCents(500), hidden });

/** A Category of the spirits named `name`, with the items given. */
const category = (name: string, items: readonly MenuItemDetails[]) =>
  Category.create({ slug: Slug.parse(name.toLowerCase()), section: 'spirits', name: text(name), servingSize: null, position: Position.of(1), items });

const group = (name: string, items: readonly MenuItemDetails[]): OwnGroupDetails => ({ id: null, name: text(name), servingSize: null, items });
const pickOf = (picked: Cocktail | Category, nightPrice: number | null = null): Pick => ({
  kind: picked instanceof Cocktail ? 'cocktail' : 'category',
  id: picked.id,
  nightPrice: nightPrice === null ? null : Money.ofCents(nightPrice),
});

/** A night with the menu given. */
const nightWith = (menu: SpecialNightMenuDetails) =>
  SpecialNight.create({
    details: { title: text('Halloween'), shortText: null, menu },
    banner: Photo.of({ file: 'banner.webp', width: 1920, height: 640, alt: text('Pumpkins') }),
  });

/** Each part of the menu by its names, as guests read them, and each picked Cocktail with its price. */
const named = (menu: GuestMenu) => ({
  ownGroups: menu.ownGroups.map((g) => [g.name.en, ...g.items.map((i) => i.name.en)]),
  signatureCocktails: menu.signatureCocktails.map(({ cocktail: c, price }) => `${c.name} ${price.cents}`),
  classicCocktails: menu.classicCocktails.map(({ cocktail: c, price }) => `${c.name} ${price.cents}`),
  categories: menu.categories.map((c) => [c.name.en, ...c.itemsShownToGuests().map((i) => i.name.en)]),
});

describe("a Special night's menu as guests see it", () => {
  const tarator = cocktail('Tarator');
  const blue = cocktail('Blue');
  const negroni = cocktail('Negroni', { signature: false, price: 900 });
  const whisky = category('Whisky', [item('Jura 10'), item('anCnoc')]);
  const gin = category('Gin', [item('Tanqueray')]);
  const regularMenu = { cocktails: [negroni, blue, tarator], categories: [gin, whisky] };

  it('comes in the fixed order, Own groups, Signature cocktails, Classic cocktails, Categories, each part in the night’s order', () => {
    const night = nightWith({
      ownGroups: [group('Potions', [item('Witch’s brew')]), group('Shots', [item('Ghost')])],
      // the parts mixed, and each part in an order of the night's own, not the regular menu's
      picks: [pickOf(whisky), pickOf(negroni), pickOf(tarator), pickOf(gin), pickOf(blue)],
    });

    expect(named(guestMenuOf({ night, ...regularMenu }))).toEqual({
      ownGroups: [['Potions', 'Witch’s brew'], ['Shots', 'Ghost']],
      signatureCocktails: ['Tarator 1000', 'Blue 1000'],
      classicCocktails: ['Negroni 900'],
      categories: [['Whisky', 'Jura 10', 'anCnoc'], ['Gin', 'Tanqueray']],
    });
  });

  it('shows a picked Cocktail at its Night price, in place of its own, and one without at its own', () => {
    const night = nightWith({ ownGroups: [], picks: [pickOf(tarator, 800), pickOf(blue), pickOf(negroni, 0)] });

    expect(named(guestMenuOf({ night, ...regularMenu }))).toMatchObject({ signatureCocktails: ['Tarator 800', 'Blue 1000'], classicCocktails: ['Negroni 0'] });
  });

  it('leaves out what guests don’t see: hidden MenuItems, and an Own group, a picked Category or a picked Cocktail with nothing to show', () => {
    const mojito = cocktail('Mojito', { hidden: true });
    const rum = category('Rum', [item('Havana 3', true)]);
    const ginPartly = category('Gin', [item('Tanqueray', true), item('Hendrick’s')]);
    const night = nightWith({
      ownGroups: [group('Potions', [item('Witch’s brew'), item('Blood moon', true)]), group('Hidden only', [item('Ghost', true)]), group('Empty', [])],
      picks: [pickOf(mojito), pickOf(tarator), pickOf(rum), pickOf(ginPartly)],
    });

    const menu = guestMenuOf({ night, cocktails: [mojito, tarator], categories: [rum, ginPartly] });

    expect(named(menu)).toEqual({
      ownGroups: [['Potions', 'Witch’s brew']],
      signatureCocktails: ['Tarator 1000'],
      classicCocktails: [],
      categories: [['Gin', 'Hendrick’s']],
    });
  });

  it('passes over a Pick of something no longer on the regular menu', () => {
    const night = nightWith({ ownGroups: [], picks: [pickOf(cocktail('Gone')), pickOf(tarator), pickOf(category('Gone', [item('Rum')]))] });

    expect(named(guestMenuOf({ night, ...regularMenu }))).toEqual({ ownGroups: [], signatureCocktails: ['Tarator 1000'], classicCocktails: [], categories: [] });
  });

  it('shows the regular menu as it is now: a new price, or a Cocktail made Classic, at once', () => {
    const sour = cocktail('Sour');
    const rum = category('Rum', [item('Havana 3')]);
    const night = nightWith({ ownGroups: [], picks: [pickOf(sour), pickOf(rum)] });
    const regular = { cocktails: [sour], categories: [rum] };
    expect(named(guestMenuOf({ night, ...regular }))).toMatchObject({ signatureCocktails: ['Sour 1000'] });

    sour.edit({ details: { ...detailsOf(sour), signature: false, slogan: null, description: null, accentColour: null, price: Money.ofCents(1200) } });
    const [havana] = rum.items;
    rum.edit({ slug: rum.slug, section: rum.section, name: rum.name, servingSize: rum.servingSize, position: rum.position, items: [{ ...havana!, price: Money.ofCents(650) }] });

    const menu = guestMenuOf({ night, ...regular });
    expect(named(menu)).toMatchObject({ signatureCocktails: [], classicCocktails: ['Sour 1200'] });
    expect(menu.categories[0]?.itemsShownToGuests()[0]?.price?.cents).toBe(650);
  });
});
