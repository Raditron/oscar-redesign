// Seam: the HTTP API of the fully composed backend. A Special night's menu (#48) is saved with the rest of the night, in
// the same one call: its Own groups, each with MenuItems of its own, and its Picks, a Cocktail (perhaps at a Night price)
// or a whole Category of the regular menu, by its id. Group and item ids work as a Category's items do: null makes a
// new one, an id keeps it, one left out is gone. Deleting a Cocktail or a Category drops it from every night that picked
// it, in the same request.
import { describe, expect, it } from 'vitest';
import { addCategory, SCOTCH } from '../support/categories.ts';
import { addCocktail, NEGRONI, TARATOR } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import {
  addSpecialNight,
  adminSpecialNightList,
  asSent,
  categoryPick,
  cocktailPick,
  EMPTY_MENU,
  HALLOWEEN,
  newGroup,
  newLine,
  postSpecialNight,
  putSpecialNight,
  type AdminSpecialNight,
} from '../support/special-nights.ts';
import { asAdmin, freshDatabase, type TestApi } from '../support/test-backend.ts';

/** Tarator (Signature), a Negroni (Classic) and Scotch whisky on the regular menu, as an Admin adds them. */
async function regularMenu(api: TestApi) {
  return { tarator: await addCocktail(api, TARATOR), negroni: await addCocktail(api, NEGRONI), scotch: await addCategory(api, SCOTCH) };
}

describe("a Special night's menu", () => {
  it('comes with a new night, in the one form upload: each Own group and MenuItem gets an id, the Picks are kept as sent', async () => {
    const { api } = await asAdmin();
    const { tarator, scotch } = await regularMenu(api);
    const menu = {
      ownGroups: [{ ...newGroup('Potions', [newLine('Witch’s brew'), { ...newLine('Blood moon', null), hidden: true }]), servingSize: { bg: '50 ml', en: '50 ml' } }],
      picks: [cocktailPick(tarator.id, 800), categoryPick(scotch.id)],
    };

    const night = await addSpecialNight(api, { ...HALLOWEEN, menu });

    expect(night.menu).toEqual({
      ownGroups: [
        {
          id: expect.any(String),
          name: { bg: 'Potions', en: 'Potions' },
          servingSize: { bg: '50 ml', en: '50 ml' },
          items: [
            { ...newLine('Witch’s brew'), id: expect.any(String) },
            { ...newLine('Blood moon', null), hidden: true, id: expect.any(String) },
          ],
        },
      ],
      picks: [
        { kind: 'cocktail', id: tarator.id, nightPrice: 800 },
        { kind: 'category', id: scotch.id, nightPrice: null },
      ],
    });
    expect(await adminSpecialNightList(api)).toEqual([night]);
  });

  it('is changed with the rest of the night: a group or item sent with its id stays that one, null makes a new one, one left out is gone', async () => {
    const { api } = await asAdmin();
    const { tarator, negroni, scotch } = await regularMenu(api);
    const night = await addSpecialNight(api, {
      ...HALLOWEEN,
      menu: { ownGroups: [newGroup('Potions', [newLine('Witch’s brew'), newLine('Blood moon')]), newGroup('Shots', [newLine('Ghost')])], picks: [cocktailPick(tarator.id)] },
    });
    const [potions] = night.menu.ownGroups;
    const [brew, moon] = potions!.items;

    const response = await putSpecialNight(api, night.id, {
      ...asSent(night),
      menu: {
        ownGroups: [{ ...potions!, items: [{ ...moon!, price: 900 }, brew, newLine('Pumpkin sour')] }],
        picks: [categoryPick(scotch.id), cocktailPick(negroni.id, 700), cocktailPick(tarator.id)],
      },
    });

    expectStatus(response, 200);
    const changed: AdminSpecialNight = response.body;
    expect(changed.menu).toEqual({
      ownGroups: [{ ...potions, items: [{ ...moon, price: 900 }, brew, { ...newLine('Pumpkin sour'), id: expect.any(String) }] }],
      picks: [categoryPick(scotch.id), cocktailPick(negroni.id, 700), cocktailPick(tarator.id)],
    });
    expect(await adminSpecialNightList(api)).toEqual([changed]);
  });

  it('may be emptied: a night is kept with no Own group and no Pick, a draft', async () => {
    const { api } = await asAdmin();
    const { tarator } = await regularMenu(api);
    const night = await addSpecialNight(api, { ...HALLOWEEN, menu: { ownGroups: [newGroup('Potions', [newLine('Ghost')])], picks: [cocktailPick(tarator.id)] } });

    const response = await putSpecialNight(api, night.id, { ...asSent(night), menu: EMPTY_MENU });

    expectStatus(response, 200);
    expect(response.body.menu).toEqual(EMPTY_MENU);
  });

  it('is copied by Duplicate: the same Own groups and MenuItems, the same Picks and Night prices', async () => {
    const { api, authorization } = await asAdmin();
    const { tarator, scotch } = await regularMenu(api);
    const night = await addSpecialNight(api, {
      ...HALLOWEEN,
      menu: { ownGroups: [newGroup('Potions', [newLine('Witch’s brew'), { ...newLine('Ghost', null), hidden: true }])], picks: [cocktailPick(tarator.id, 800), categoryPick(scotch.id)] },
    });

    const response = await api.post(`/admin/special-nights/${night.id}/duplicate`).set('Authorization', authorization);

    expectStatus(response, 201);
    expect(response.body.menu).toEqual(night.menu);
  });

  describe('refuses what it cannot keep with 400 VALIDATION_FAILED, naming each field, and leaves the night as it was', () => {
    /** Halloween with Potions (two items) and Tarator picked, and the regular menu it picks from. */
    async function withAMenu() {
      const { api } = await asAdmin();
      const regular = await regularMenu(api);
      const night = await addSpecialNight(api, {
        ...HALLOWEEN,
        menu: { ownGroups: [newGroup('Potions', [newLine('Witch’s brew'), newLine('Blood moon')])], picks: [cocktailPick(regular.tarator.id)] },
      });
      return { api, ...regular, night, potions: night.menu.ownGroups[0]! };
    }

    it('no menu at all: a missing menu is not an empty one', async () => {
      const { api, night } = await withAMenu();
      const { menu: _menu, ...withoutMenu } = asSent(night);

      expectValidationFailed(await putSpecialNight(api, night.id, withoutMenu), ['menu']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });

    it('a group or item the MenuItem rules refuse: a blank name, a negative price, a note in one language', async () => {
      const { api, night, potions } = await withAMenu();
      const [brew, moon] = potions.items;
      const menu = {
        ownGroups: [{ ...potions, name: { bg: 'Отвари', en: ' ' }, items: [{ ...brew, price: -100 }, { ...moon, note: { bg: 'кръв', en: '' } }] }],
        picks: [],
      };

      const response = await putSpecialNight(api, night.id, { ...asSent(night), menu });

      expectValidationFailed(response, ['menu.ownGroups.0.name.en', 'menu.ownGroups.0.items.0.price', 'menu.ownGroups.0.items.1.note.en']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });

    it('a Night price below zero, a Night price on a picked Category, and the same Cocktail or Category picked twice', async () => {
      const { api, night, tarator, negroni, scotch } = await withAMenu();
      const twice = [cocktailPick(negroni.id), categoryPick(scotch.id), cocktailPick(negroni.id, 700)];
      const send = (picks: readonly object[]) => putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [], picks } });

      const belowZero = await send([cocktailPick(tarator.id, -1)]);
      const onACategory = await send([cocktailPick(tarator.id), { ...categoryPick(scotch.id), nightPrice: 500 }]);
      const repeated = await send(twice);
      const repeatedCategory = await send([categoryPick(scotch.id), categoryPick(scotch.id)]);

      expectValidationFailed(belowZero, ['menu.picks.0.nightPrice']);
      expectValidationFailed(onACategory, ['menu.picks.1.nightPrice']);
      expectValidationFailed(repeated, ['menu.picks.2.id']);
      expectValidationFailed(repeatedCategory, ['menu.picks.1.id']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });

    it('a Pick of something other than a Cocktail or a Category', async () => {
      const { api, night, tarator } = await withAMenu();

      const response = await putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [], picks: [{ kind: 'shot', id: tarator.id, nightPrice: null }] } });

      expectValidationFailed(response, ['menu.picks.0.kind']);
    });

    it('a group or an item listed twice, on the id of the second one', async () => {
      const { api, night, potions } = await withAMenu();
      const [brew] = potions.items;

      const groups = await putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [potions, potions], picks: [] } });
      const items = await putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [{ ...potions, items: [brew, brew] }], picks: [] } });

      expectValidationFailed(groups, ['menu.ownGroups.1.id']);
      expectValidationFailed(items, ['menu.ownGroups.0.items.1.id']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });

    it('a group or an item id the night doesn’t have (removed meanwhile, in another tab), on that id', async () => {
      const { api, night, potions } = await withAMenu();
      const [brew] = potions.items;

      const group = await putSpecialNight(api, night.id, {
        ...asSent(night),
        menu: { ownGroups: [potions, { ...newGroup('Shots', []), id: 'no-such-group' }], picks: [] },
      });
      const item = await putSpecialNight(api, night.id, {
        ...asSent(night),
        menu: { ownGroups: [newGroup('Shots', [newLine('Ghost')]), { ...potions, items: [brew, { ...newLine('Gone'), id: 'no-such-item' }] }], picks: [] },
      });

      expectValidationFailed(group, ['menu.ownGroups.1.id']);
      expectValidationFailed(item, ['menu.ownGroups.1.items.1.id']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });

    it('a Pick of a Cocktail or a Category not on the regular menu (deleted meanwhile), on its id; a new night too', async () => {
      const { api, night, tarator } = await withAMenu();

      const cocktail = await putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [], picks: [cocktailPick(tarator.id), cocktailPick('no-such-cocktail')] } });
      const category = await putSpecialNight(api, night.id, { ...asSent(night), menu: { ownGroups: [], picks: [categoryPick(tarator.id)] } });
      const added = await postSpecialNight(api, { ...HALLOWEEN, menu: { ownGroups: [], picks: [categoryPick('no-such-category')] } });

      expectValidationFailed(cocktail, ['menu.picks.1.id']);
      expectValidationFailed(category, ['menu.picks.0.id']);
      expectValidationFailed(added, ['menu.picks.0.id']);
      expect(await adminSpecialNightList(api)).toEqual([night]);
    });
  });
});

// Deleting from the regular menu takes the Pick off every night that picked it, in the same request, so no night points
// at something gone. The rest of each night stays as it was, and so does a night that never picked it.
describe('deleting from the regular menu', () => {
  /** Halloween picking Tarator, the Negroni and Scotch whisky; Party picking only the Negroni; Calm picking nothing. */
  async function threeNights() {
    const { api, authorization } = await asAdmin();
    const { tarator, negroni, scotch } = await regularMenu(api);
    const potions = newGroup('Potions', [newLine('Witch’s brew')]);
    const halloween = await addSpecialNight(api, {
      ...HALLOWEEN,
      menu: { ownGroups: [potions], picks: [cocktailPick(tarator.id, 800), categoryPick(scotch.id), cocktailPick(negroni.id)] },
    });
    const party = await addSpecialNight(api, { ...HALLOWEEN, title: { bg: 'Парти', en: 'Party' }, menu: { ownGroups: [], picks: [cocktailPick(negroni.id)] } });
    const calm = await addSpecialNight(api, { ...HALLOWEEN, title: { bg: 'Тиха вечер', en: 'A calm night' }, menu: { ownGroups: [potions], picks: [] } });
    return { api, authorization, tarator, negroni, scotch, halloween, party, calm };
  }

  /** Every night, by its English title. */
  const byTitle = async (api: TestApi) => Object.fromEntries((await adminSpecialNightList(api)).map((night) => [night.title.en, night]));

  it('a Cocktail drops it from every night that picked it, and leaves the rest of each night as it was', async () => {
    const { api, authorization, tarator, negroni, scotch, halloween, party, calm } = await threeNights();

    expectStatus(await api.delete(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), 204);

    expect(await byTitle(api)).toEqual({
      Halloween: { ...halloween, menu: { ...halloween.menu, picks: [cocktailPick(tarator.id, 800), categoryPick(scotch.id)] } },
      Party: { ...party, menu: EMPTY_MENU },
      'A calm night': calm,
    });
  });

  it('a Category drops it from every night that picked it', async () => {
    const { api, authorization, tarator, negroni, scotch, halloween, party, calm } = await threeNights();

    expectStatus(await api.delete(`/admin/categories/${scotch.id}`).set('Authorization', authorization), 204);

    expect(await byTitle(api)).toEqual({
      Halloween: { ...halloween, menu: { ...halloween.menu, picks: [cocktailPick(tarator.id, 800), cocktailPick(negroni.id)] } },
      Party: party,
      'A calm night': calm,
    });
  });

  // There are no transactions: the delete and each night's save are steps of their own. A night that can't be saved is
  // passed over, never the end of it, and the failure is answered once every night has been tried. Asked again, the
  // delete finds the thing gone, and still takes it off every night that names it before it answers 404.
  describe('when a night can’t be saved on the way', () => {
    /**
     * Party, Halloween and a calm night, each picking the Negroni and Scotch whisky, on a database that refuses to save
     * Party (added first, so the first night tried), as a server may fail half-way through; and what the backend logged.
     */
    async function partyCannotBeSaved() {
      const db = await freshDatabase();
      const logged: unknown[] = [];
      const { api, authorization } = await asAdmin({ db, logger: { error: (_message, error) => void logged.push(error) } });
      const { negroni, scotch } = await regularMenu(api);
      for (const en of ['Party', 'Halloween', 'A calm night']) {
        await addSpecialNight(api, { ...HALLOWEEN, title: { bg: en, en }, menu: { ownGroups: [], picks: [cocktailPick(negroni.id), categoryPick(scotch.id)] } });
      }
      await db.command({ collMod: 'specialNights', validator: { 'title.en': { $ne: 'Party' } } });
      const savingWorksAgain = async () => void (await db.command({ collMod: 'specialNights', validator: {} }));
      /** The ids each night picks, by its English title. */
      const picksByTitle = async () => Object.fromEntries((await adminSpecialNightList(api)).map((night) => [night.title.en, night.menu.picks.map((pick) => pick.id)]));
      return { api, authorization, negroni, scotch, logged, savingWorksAgain, picksByTitle };
    }

    it.each([
      { what: 'a Cocktail', route: 'cocktails', deleted: 'negroni', left: 'scotch' },
      { what: 'a Category', route: 'categories', deleted: 'scotch', left: 'negroni' },
    ] as const)('deleting $what still drops it from every other night, then answers 500 and logs why; asked again, it drops it from that night too, and answers 404', async ({ route, deleted, left }) => {
      const setup = await partyCannotBeSaved();
      const { api, authorization, negroni, scotch, logged, picksByTitle } = setup;
      const gone = setup[deleted].id, kept = setup[left].id;

      const first = await api.delete(`/admin/${route}/${gone}`).set('Authorization', authorization);

      expectStatus(first, 500);
      expect(logged, 'the failure, logged once').toHaveLength(1);
      expect(String(logged[0]), 'saying what was being dropped').toContain(gone);
      expect(await picksByTitle()).toEqual({ Party: [negroni.id, scotch.id], Halloween: [kept], 'A calm night': [kept] });

      await setup.savingWorksAgain();
      const again = await api.delete(`/admin/${route}/${gone}`).set('Authorization', authorization);

      expectStatus(again, 404);
      expect(await picksByTitle()).toEqual({ Party: [kept], Halloween: [kept], 'A calm night': [kept] });
    });
  });
});
