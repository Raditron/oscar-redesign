// Seam: the domain layer, without HTTP or a database. Which Special night is On is kept apart from the nights (one
// pointer, see the repository), but what may be On is the bar's rule (#46, #49): a night is On only with a line on its
// menu, a MenuItem of an Own group (hidden or not) or a Pick of something the regular menu still has (hidden or not);
// and the night that is On can't be deleted until it is switched off.
import { describe, expect, it } from 'vitest';
import type { MenuItemDetails } from '../../src/domain/categories/category.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Money } from '../../src/domain/shared/money.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import type { OwnGroupDetails, Pick, SpecialNightMenuDetails } from '../../src/domain/special-nights/special-night-menu.ts';
import {
  EmptyMenuError,
  menuHasALine,
  refuseDeletingTheNightOn,
  refuseEmptyMenu,
  SpecialNightOnError,
} from '../../src/domain/special-nights/special-night-on.ts';
import { SpecialNight } from '../../src/domain/special-nights/special-night.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const text = (en: string) => LocalizedText.of({ bg: en, en });

/** A night with the menu given. */
const nightWith = (menu: SpecialNightMenuDetails) =>
  SpecialNight.create({
    details: { title: text('Halloween'), shortText: null, menu },
    banner: Photo.of({ file: 'banner.webp', width: 1920, height: 640, alt: text('Pumpkins') }),
  });

const line = (name: string, hidden = false): MenuItemDetails => ({ id: null, name: text(name), note: null, price: Money.ofCents(800), hidden });
const group = (name: string, items: readonly MenuItemDetails[]): OwnGroupDetails => ({ id: null, name: text(name), servingSize: null, items });
const pickedCocktail = (id: string): Pick => ({ kind: 'cocktail', id, nightPrice: null });
const pickedCategory = (id: string): Pick => ({ kind: 'category', id, nightPrice: null });

/** The regular menu as it is now: by ids alone, which is all the rule asks of it. Hidden ones are in it too. */
const REGULAR_MENU = { cocktails: [{ id: 'tarator' }, { id: 'negroni' }], categories: [{ id: 'whisky' }] };

describe('a Special night has a line on its menu', () => {
  it('with a MenuItem of an Own group, a hidden one too', () => {
    const night = nightWith({ ownGroups: [group('Potions', [line('Blood moon', true)])], picks: [] });

    expect(menuHasALine({ night, ...REGULAR_MENU })).toBe(true);
  });

  it('with a Pick of a Cocktail or a Category the regular menu has', () => {
    expect(menuHasALine({ night: nightWith({ ownGroups: [], picks: [pickedCocktail('negroni')] }), ...REGULAR_MENU })).toBe(true);
    expect(menuHasALine({ night: nightWith({ ownGroups: [], picks: [pickedCategory('whisky')] }), ...REGULAR_MENU })).toBe(true);
  });

  it('not with Own groups that have no MenuItems, nor with none at all', () => {
    expect(menuHasALine({ night: nightWith({ ownGroups: [group('Potions', [])], picks: [] }), ...REGULAR_MENU })).toBe(false);
    expect(menuHasALine({ night: nightWith({ ownGroups: [], picks: [] }), ...REGULAR_MENU })).toBe(false);
  });

  it('not with a Pick of something no longer on the regular menu (its drop from the night failed half-way)', () => {
    const night = nightWith({ ownGroups: [], picks: [pickedCocktail('gone'), pickedCategory('tarator')] });

    expect(menuHasALine({ night, ...REGULAR_MENU }), 'a Cocktail gone, and a Category by a Cocktail’s id').toBe(false);
  });
});

describe('a night that would be On', () => {
  it('is refused with EmptyMenuError when its menu has no line', () => {
    const night = nightWith({ ownGroups: [group('Potions', [])], picks: [pickedCocktail('gone')] });

    expectRefusal(() => refuseEmptyMenu({ night, ...REGULAR_MENU }), EmptyMenuError);
  });

  it('passes with one', () => {
    const night = nightWith({ ownGroups: [], picks: [pickedCocktail('gone'), pickedCocktail('tarator')] });

    expect(() => refuseEmptyMenu({ night, ...REGULAR_MENU })).not.toThrow();
  });
});

describe('deleting a night', () => {
  const night = nightWith({ ownGroups: [], picks: [] });

  it('is refused with SpecialNightOnError while it is the one On', () => {
    expectRefusal(() => refuseDeletingTheNightOn({ night, idOn: night.id }), SpecialNightOnError);
  });

  it('is allowed while another is On, or none', () => {
    expect(() => refuseDeletingTheNightOn({ night, idOn: 'another' })).not.toThrow();
    expect(() => refuseDeletingTheNightOn({ night, idOn: null })).not.toThrow();
  });
});
