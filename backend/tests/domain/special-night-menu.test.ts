// Seam: the domain layer, without HTTP or a database. A Special night's menu (#48) mixes what is made only for the
// night with what is picked from the regular menu: Own groups, shaped like a Category, each with MenuItems of its own;
// and Picks, a Cocktail or a whole Category by its id, a picked Cocktail perhaps at a Night price. Both in the Admin's
// order. A night may be kept with an empty menu, as a draft.
import { describe, expect, it } from 'vitest';
import { Category, DuplicateMenuItemError, type MenuItem, type MenuItemDetails } from '../../src/domain/categories/category.ts';
import { BlankTextError, LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { InvalidMoneyError, Money } from '../../src/domain/shared/money.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { Slug } from '../../src/domain/shared/slug.ts';
import {
  DuplicateOwnGroupError,
  DuplicatePickError,
  NightPriceOnCategoryError,
  UnknownOwnGroupError,
  UnknownOwnItemError,
  type SpecialNightMenu,
  type SpecialNightMenuDetails,
  type OwnGroup,
  type OwnGroupDetails,
  type Pick,
} from '../../src/domain/special-nights/special-night-menu.ts';
import { SpecialNight } from '../../src/domain/special-nights/special-night.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const EMPTY_MENU: SpecialNightMenuDetails = { ownGroups: [], picks: [] };
const FIFTY_ML = LocalizedText.of({ bg: '50 ml', en: '50 ml' });

/** Halloween, with the menu given. */
const halloween = (menu: SpecialNightMenuDetails) => ({
  details: { title: LocalizedText.of({ bg: 'Хелоуин', en: 'Halloween' }), shortText: null, menu },
  banner: Photo.of({ file: 'banner.webp', width: 1920, height: 640, alt: LocalizedText.of({ bg: 'Тикви', en: 'Pumpkins' }) }),
});

/** A new MenuItem of an Own group (no id yet), named the same in both languages, shown to guests unless hidden. */
const newItem = (name: string, price: Money | null = Money.ofCents(800), hidden = false): MenuItemDetails => ({
  id: null,
  name: LocalizedText.of({ bg: name, en: name }),
  note: null,
  price,
  hidden,
});

/** A new Own group (no id yet), named the same in both languages, with no serving size. */
const newGroup = (name: string, items: readonly MenuItemDetails[]): OwnGroupDetails => ({
  id: null,
  name: LocalizedText.of({ bg: name, en: name }),
  servingSize: null,
  items,
});

/**
 * A group or an item already on the menu, as an edit sends it back: with its id, its fields as they are (copied one by
 * one, so either may as well be a class with getters), changed as `changes` say.
 */
function kept(group: OwnGroup, changes?: Partial<OwnGroupDetails>): OwnGroupDetails;
function kept(item: MenuItem, changes?: Partial<MenuItemDetails>): MenuItemDetails;
function kept(part: OwnGroup | MenuItem, changes: object = {}): OwnGroupDetails | MenuItemDetails {
  if ('items' in part) return { id: part.id, name: part.name, servingSize: part.servingSize, items: part.items.map((item) => kept(item)), ...changes };
  return { id: part.id, name: part.name, note: part.note, price: part.price, hidden: part.hidden, ...changes };
}

/** What `act` throws, to look at, or undefined when it throws nothing. */
function refusalOf(act: () => unknown): unknown {
  try {
    act();
  } catch (error) {
    return error;
  }
  return undefined;
}

const pickedCocktail =(id: string, nightPrice: Money | null = null): Pick => ({ kind: 'cocktail', id, nightPrice });
const pickedCategory = (id: string): Pick => ({ kind: 'category', id, nightPrice: null });

describe("a Special night's menu", () => {
  it('may be empty: a night is kept with no Own group and no Pick, as a draft with no line yet', () => {
    const night = SpecialNight.create(halloween(EMPTY_MENU));

    expect([night.ownGroups, night.picks, night.menuHasALine()]).toEqual([[], [], false]);
  });

  describe('Own groups', () => {
    it('are kept in the order given, each with its MenuItems in theirs, as a Category keeps them: an id for each', () => {
      const potions = { ...newGroup('Potions', [newItem('Witch’s brew'), newItem('Blood moon', null, true)]), servingSize: FIFTY_ML };

      const night = SpecialNight.create(halloween({ ownGroups: [potions, newGroup('Shots', [])], picks: [] }));

      const [first, second] = night.ownGroups;
      expect([first?.name.en, first?.servingSize?.en, second?.name.en, second?.items]).toEqual(['Potions', '50 ml', 'Shots', []]);
      expect(first?.items.map((item) => [item.name.en, item.price?.cents ?? null, item.hidden])).toEqual([
        ['Witch’s brew', 800, false],
        ['Blood moon', null, true],
      ]);
      const ids = [first?.id, second?.id, ...(first?.items ?? []).map((item) => item.id)];
      expect(ids).toEqual([expect.any(String), expect.any(String), expect.any(String), expect.any(String)]);
      expect(new Set(ids).size, 'each its own').toBe(4);
    });

    // A line of an Own group is a MenuItem, as a Category's is: made of the same value objects, kept by the same rule.
    describe('have lines that follow the rules of every MenuItem', () => {
      /** A night whose one Own group has the line an Admin typed, made into the domain's values as a request is. */
      const nightWithLine = ({ name = { bg: 'Отвара', en: 'Potion' }, note = null, priceCents = 800 }: {
        readonly name?: { readonly bg: string; readonly en: string };
        readonly note?: { readonly bg: string; readonly en: string } | null;
        readonly priceCents?: number | null;
      }) => () => {
        const line: MenuItemDetails = {
          id: null,
          name: LocalizedText.of(name),
          note: note === null ? null : LocalizedText.of(note),
          price: priceCents === null ? null : Money.ofCents(priceCents),
          hidden: false,
        };
        return SpecialNight.create(halloween({ ownGroups: [newGroup('Potions', [line])], picks: [] }));
      };

      it('a name in both languages, never blank in either', () => {
        expectRefusal(nightWithLine({ name: { bg: ' ', en: 'Potion' } }), BlankTextError);
        expectRefusal(nightWithLine({ name: { bg: 'Отвара', en: '' } }), BlankTextError);
      });

      it('a note in both languages, or none: never in one language only', () => {
        expectRefusal(nightWithLine({ note: { bg: 'кръв', en: '' } }), BlankTextError);
        expect(nightWithLine({ note: null })().ownGroups[0]?.items[0]?.note).toBeNull();
      });

      it('a price in whole euro cents, never below zero; none while it is unconfirmed, and 0 € is a price', () => {
        expectRefusal(nightWithLine({ priceCents: -100 }), InvalidMoneyError);
        expectRefusal(nightWithLine({ priceCents: 12.5 }), InvalidMoneyError);
        expect(nightWithLine({ priceCents: null })().ownGroups[0]?.items[0]?.price).toBeNull();
        expect(nightWithLine({ priceCents: 0 })().ownGroups[0]?.items[0]?.price?.cents).toBe(0);
      });

      it('given the same, come out as a Category’s MenuItems do: in that order, each with an id of its own', () => {
        const items = [
          newItem('Witch’s brew'),
          { ...newItem('Blood moon', null, true), note: LocalizedText.of({ bg: 'с кръв', en: 'with blood' }) },
          newItem('On the house', Money.ofCents(0)),
        ];
        const category = Category.create({
          slug: Slug.parse('potions'),
          section: 'shots',
          name: LocalizedText.of({ bg: 'Отвари', en: 'Potions' }),
          servingSize: null,
          position: Position.of(1),
          items,
        });

        const night = SpecialNight.create(halloween({ ownGroups: [newGroup('Potions', items)], picks: [] }));

        const withoutIds = (lines: readonly MenuItem[]) => lines.map(({ id: _id, ...line }) => line);
        expect(withoutIds(night.ownGroups[0]!.items)).toEqual(withoutIds(category.items));
        expect(night.ownGroups[0]!.items.map((item) => item.id)).toEqual([expect.any(String), expect.any(String), expect.any(String)]);
      });
    });

    it('may not come with ids on a new night, which has no group or item to name', () => {
      const claimed = { ...newGroup('Potions', []), id: 'potions' };
      const claimedItem = newGroup('Potions', [{ ...newItem('Witch’s brew'), id: 'brew' }]);

      expectRefusal(() => SpecialNight.create(halloween({ ownGroups: [claimed], picks: [] })), UnknownOwnGroupError);
      expectRefusal(() => SpecialNight.create(halloween({ ownGroups: [claimedItem], picks: [] })), UnknownOwnItemError);
    });

    describe('when the night is edited', () => {
      /** Halloween with Potions (two items) and Shots (one). */
      const withTwoGroups = () =>
        SpecialNight.create(
          halloween({
            ownGroups: [newGroup('Potions', [newItem('Witch’s brew'), newItem('Blood moon')]), newGroup('Shots', [newItem('Ghost')])],
            picks: [],
          }),
        );

      it('keeps each group and item sent with its id as it was, adds those with none, and drops those left out', () => {
        const night = withTwoGroups();
        const [potions, shots] = night.ownGroups;
        const [brew, moon] = potions!.items;

        night.edit({
          ...halloween({
            ownGroups: [
              kept(shots!, { items: [newItem('Phantom')] }),
              kept(potions!, { items: [kept(moon!, { price: Money.ofCents(900) }), kept(brew!), newItem('Pumpkin sour')] }),
            ],
            picks: [],
          }),
        });

        const [first, second] = night.ownGroups;
        expect([first?.id, second?.id]).toEqual([shots!.id, potions!.id]);
        expect(first?.items.map((item) => item.name.en)).toEqual(['Phantom']);
        expect(first?.items[0]?.id, 'a new item, Ghost left out').not.toBe(shots!.items[0]!.id);
        expect(second?.items.map((item) => [item.id, item.name.en, item.price?.cents])).toEqual([
          [moon!.id, 'Blood moon', 900],
          [brew!.id, 'Witch’s brew', 800],
          [expect.any(String), 'Pumpkin sour', 800],
        ]);
      });

      it('refuses a group id the night doesn’t have, saying which, and changes nothing', () => {
        const night = withTwoGroups();
        const before = night.ownGroups;

        const refusal = refusalOf(() => night.edit(halloween({ ownGroups: [kept(before[0]!), { ...newGroup('Gone', []), id: 'no-such-group' }], picks: [] })));

        expect(refusal).toBeInstanceOf(UnknownOwnGroupError);
        expect(refusal).toMatchObject({ group: 1 });
        expect(night.ownGroups).toBe(before);
      });

      it('refuses an item id its group doesn’t have, even one of another group, saying which group and which item', () => {
        const night = withTwoGroups();
        const [potions, shots] = night.ownGroups;

        const refusal = refusalOf(() =>
          night.edit(halloween({ ownGroups: [kept(potions!), kept(shots!, { items: [kept(shots!.items[0]!), kept(potions!.items[0]!)] })], picks: [] })),
        );

        expect(refusal).toBeInstanceOf(UnknownOwnItemError);
        expect(refusal).toMatchObject({ group: 1, item: 1 });
      });

      it('refuses the same group twice, and the same item twice in its group', () => {
        const night = withTwoGroups();
        const [potions] = night.ownGroups;

        expectRefusal(() => night.edit(halloween({ ownGroups: [kept(potions!), kept(potions!)], picks: [] })), DuplicateOwnGroupError);
        expectRefusal(
          () => night.edit(halloween({ ownGroups: [kept(potions!, { items: [kept(potions!.items[0]!), kept(potions!.items[0]!)] })], picks: [] })),
          DuplicateMenuItemError,
        );
      });
    });
  });

  describe('Picks', () => {
    it('are kept in the order given: Cocktails, a picked one perhaps at a Night price, and whole Categories', () => {
      const picks = [pickedCocktail('tarator', Money.ofCents(800)), pickedCategory('whisky'), pickedCocktail('negroni')];

      const night = SpecialNight.create(halloween({ ownGroups: [], picks }));

      expect(night.picks.map(({ kind, id, nightPrice }) => [kind, id, nightPrice?.cents ?? null])).toEqual([
        ['cocktail', 'tarator', 800],
        ['category', 'whisky', null],
        ['cocktail', 'negroni', null],
      ]);
    });

    it('a Night price is Money: a negative one never gets as far as a Pick', () => {
      expectRefusal(() => pickedCocktail('tarator', Money.ofCents(-100)), InvalidMoneyError);
    });

    it('refuses a Night price on a picked Category, which always shows its own prices, saying which Pick', () => {
      const refusal = refusalOf(() =>
        SpecialNight.create(halloween({ ownGroups: [], picks: [pickedCocktail('tarator'), { ...pickedCategory('whisky'), nightPrice: Money.ofCents(500) }] })),
      );

      expect(refusal).toBeInstanceOf(NightPriceOnCategoryError);
      expect(refusal).toMatchObject({ pick: 1 });
    });

    it('refuses the same Cocktail picked twice, or the same Category, saying which; a Cocktail and a Category are never the same', () => {
      const twice = (pick: Pick) => refusalOf(() => SpecialNight.create(halloween({ ownGroups: [], picks: [pick, pickedCocktail('mojito'), { ...pick }] })));

      for (const refusal of [twice(pickedCocktail('tarator')), twice(pickedCategory('whisky'))]) {
        expect(refusal).toBeInstanceOf(DuplicatePickError);
        expect(refusal).toMatchObject({ pick: 2 });
      }
      expect(SpecialNight.create(halloween({ ownGroups: [], picks: [pickedCocktail('same-id'), pickedCategory('same-id')] })).picks).toHaveLength(2);
    });

    it('refuses them when the night is edited too, and changes nothing', () => {
      const night = SpecialNight.create(halloween({ ownGroups: [], picks: [pickedCocktail('tarator')] }));
      const before = night.picks;

      expectRefusal(() => night.edit(halloween({ ownGroups: [], picks: [pickedCocktail('tarator'), pickedCocktail('tarator')] })), DuplicatePickError);
      expectRefusal(() => night.edit(halloween({ ownGroups: [], picks: [{ ...pickedCategory('whisky'), nightPrice: Money.ofCents(0) }] })), NightPriceOnCategoryError);
      expect(night.picks).toBe(before);
    });
  });

  describe('loaded back', () => {
    // A stored document can break a rule (edited by hand, or kept from before the rule); it must not load as a night that
    // can't exist.
    const restored = (menu: SpecialNightMenu) => () => SpecialNight.restore({ id: 'the-halloween', details: halloween(EMPTY_MENU).details, menu, banner: halloween(EMPTY_MENU).banner });
    const { ownGroups } = SpecialNight.create(halloween({ ownGroups: [newGroup('Potions', [newItem('Witch’s brew')])], picks: [] }));
    const potions = ownGroups[0]!;

    it('keeps its Own groups and MenuItems with the ids they have, and its Picks', () => {
      const menu = { ownGroups, picks: [pickedCocktail('tarator', Money.ofCents(800))] };

      const night = restored(menu)();

      expect([night.ownGroups, night.picks]).toEqual([menu.ownGroups, menu.picks]);
    });

    it('refuses a group listed twice, an item listed twice in its group, and the Picks a menu can’t have', () => {
      expectRefusal(restored({ ownGroups: [potions, potions], picks: [] }), DuplicateOwnGroupError);
      expectRefusal(restored({ ownGroups: [{ ...potions, items: [potions.items[0]!, potions.items[0]!] }], picks: [] }), DuplicateMenuItemError);
      expectRefusal(restored({ ownGroups: [], picks: [pickedCategory('whisky'), pickedCategory('whisky')] }), DuplicatePickError);
      expectRefusal(restored({ ownGroups: [], picks: [{ ...pickedCategory('whisky'), nightPrice: Money.ofCents(500) }] }), NightPriceOnCategoryError);
    });
  });

  it('drops a Pick, as when its Cocktail or Category is deleted from the regular menu, and says whether it had it', () => {
    const night = SpecialNight.create(halloween({ ownGroups: [], picks: [pickedCocktail('tarator'), pickedCategory('tarator'), pickedCocktail('negroni')] }));

    expect(night.dropPick({ kind: 'cocktail', id: 'tarator' })).toBe(true);
    expect(night.dropPick({ kind: 'cocktail', id: 'tarator' }), 'gone already').toBe(false);
    expect(night.dropPick({ kind: 'category', id: 'negroni' }), 'a Category of that id was never picked').toBe(false);
    expect(night.picks.map((pick) => `${pick.kind} ${pick.id}`)).toEqual(['category tarator', 'cocktail negroni']);
  });

  describe('has a line', () => {
    it('with a MenuItem of an Own group, a hidden one too', () => {
      const hiddenOnly = halloween({ ownGroups: [newGroup('Potions', [newItem('Blood moon', null, true)])], picks: [] });

      expect(SpecialNight.create(hiddenOnly).menuHasALine()).toBe(true);
    });

    it('with a Pick alone', () => {
      expect(SpecialNight.create(halloween({ ownGroups: [], picks: [pickedCategory('whisky')] })).menuHasALine()).toBe(true);
    });

    it('not with Own groups that have no MenuItems', () => {
      expect(SpecialNight.create(halloween({ ownGroups: [newGroup('Potions', [])], picks: [] })).menuHasALine()).toBe(false);
    });
  });
});
