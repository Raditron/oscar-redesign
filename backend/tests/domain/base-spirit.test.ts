// Seam: the domain layer, without HTTP or a database. A Base spirit is the spirit a Cocktail is built on, from a list
// the Admin keeps (#58): a name in both languages, which the menu's filter chip shows, and a Position, the chips'
// order. The bar starts from seven, under the keys every Cocktail stored before #58 names. A Cocktail's base is one on
// the list, and a base a Cocktail uses can't be deleted.
import { describe, expect, it } from 'vitest';
import { BaseSpirit, type BaseSpiritDetails } from '../../src/domain/base-spirits/base-spirit.ts';
import { inListOrder } from '../../src/domain/base-spirits/base-spirit-lists.ts';
import {
  BaseSpiritInUseError,
  refuseDeletingInUse,
  refuseUnknownBaseSpirit,
  UnknownBaseSpiritError,
} from '../../src/domain/base-spirits/cocktail-base-rules.ts';
import { theStartingList } from '../../src/domain/base-spirits/starting-list.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const mezcal = (position = 8): BaseSpiritDetails => ({ name: LocalizedText.of({ bg: 'Мескал', en: 'Mezcal' }), position: Position.of(position) });

const namesOf = (spirits: readonly BaseSpirit[]) => spirits.map((spirit) => spirit.name.en);

describe('BaseSpirit', () => {
  it('when created, keeps its name and position, with an id of its own', () => {
    const one = BaseSpirit.create(mezcal());
    const another = BaseSpirit.create(mezcal());

    expect([one.name.bg, one.name.en, one.position.value]).toEqual(['Мескал', 'Mezcal', 8]);
    expect(one.id).toEqual(expect.any(String));
    expect(one.id).not.toBe(another.id);
  });

  it('when edited, takes its new name and position, and stays the same base spirit', () => {
    const spirit = BaseSpirit.create(mezcal());

    spirit.edit({ name: LocalizedText.of({ bg: 'Мескал хоувен', en: 'Mezcal joven' }), position: Position.of(2) });

    expect([spirit.name.bg, spirit.name.en, spirit.position.value]).toEqual(['Мескал хоувен', 'Mezcal joven', 2]);
  });

  it('when loaded back, keeps the id it has', () => {
    const spirit = BaseSpirit.restore({ id: 'mezcal-id', details: mezcal() });

    expect([spirit.id, spirit.name.en]).toEqual(['mezcal-id', 'Mezcal']);
  });
});

describe('inListOrder', () => {
  it('puts the base spirits by position, the lowest first', () => {
    const at = (en: string, position: number) => BaseSpirit.create({ name: LocalizedText.of({ bg: en, en }), position: Position.of(position) });

    expect(namesOf(inListOrder([at('Gin', 3), at('Vodka', 1), at('Rum', 2)]))).toEqual(['Vodka', 'Rum', 'Gin']);
  });

  it('puts those that share a position in the order of their ids, the same on every load', () => {
    const at = (id: string) => BaseSpirit.restore({ id, details: { name: LocalizedText.of({ bg: id, en: id }), position: Position.of(1) } });

    expect(namesOf(inListOrder([at('c'), at('a'), at('b')]))).toEqual(['a', 'b', 'c']);
  });
});

describe('theStartingList', () => {
  it('is the seven base spirits the menu always had, under the keys stored Cocktails name, in the chips\' order', () => {
    const list = theStartingList();

    expect(list.map((spirit) => [spirit.id, spirit.name.bg, spirit.name.en, spirit.position.value])).toEqual([
      ['vodka', 'Водка', 'Vodka', 1],
      ['whiskey', 'Уиски', 'Whiskey', 2],
      ['rum', 'Ром', 'Rum', 3],
      ['tequila', 'Текила', 'Tequila', 4],
      ['gin', 'Джин', 'Gin', 5],
      ['cognac', 'Коняк', 'Cognac', 6],
      ['soju', 'Соджу', 'Soju', 7],
    ]);
  });
});

describe('a Cocktail and its base spirit', () => {
  const list = theStartingList();

  it('lets a Cocktail be on a base spirit on the list', () => {
    refuseUnknownBaseSpirit({ baseSpirit: 'gin', baseSpirits: list });
  });

  it.each([
    ['a base spirit the list does not have', 'beer'],
    ['the key in capitals', 'Gin'],
    ['the name, not the key', 'Джин'],
  ])('refuses %s', (_case, baseSpirit) => {
    expectRefusal(() => refuseUnknownBaseSpirit({ baseSpirit, baseSpirits: list }), UnknownBaseSpiritError);
  });

  it('refuses to delete a base spirit a Cocktail is on', () => {
    expectRefusal(() => refuseDeletingInUse({ id: 'gin', cocktails: [{ baseSpirit: 'vodka' }, { baseSpirit: 'gin' }] }), BaseSpiritInUseError);
  });

  it('lets one no Cocktail is on be deleted', () => {
    refuseDeletingInUse({ id: 'soju', cocktails: [{ baseSpirit: 'vodka' }, { baseSpirit: 'gin' }] });
  });
});
