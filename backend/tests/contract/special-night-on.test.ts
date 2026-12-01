// Seam: the HTTP API of the fully composed backend. An Admin switches a Special night on and off by hand (#49), and
// guests see the one that is On: GET /public/special-night answers it, its menu as guests see it, or null when none is
// on. At most one is on: switching on another swaps them in one change. A night can't be on with nothing on its menu,
// and the one that's on can't be deleted until it is switched off.
import { describe, expect, it } from 'vitest';
import { addCategory, SCOTCH } from '../support/categories.ts';
import { addCocktail, NEGRONI, TARATOR } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { fetchPhoto } from '../support/photos.ts';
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
  nightGuestsSee,
  putSpecialNight,
  switchOff,
  switchOn,
  titlesOn,
  type AdminSpecialNight,
} from '../support/special-nights.ts';
import { asAdmin, createTestBackend, freshDatabase, type TestApi } from '../support/test-backend.ts';

/** Tarator (Signature), a Negroni (Classic) and Scotch whisky on the regular menu, as an Admin adds them. */
async function regularMenu(api: TestApi) {
  return { tarator: await addCocktail(api, TARATOR), negroni: await addCocktail(api, NEGRONI), scotch: await addCategory(api, SCOTCH) };
}

/** A night of its own, named the same in both languages, with one line of its own unless its menu is given. */
const night = (en: string, menu: object = { ownGroups: [newGroup('Potions', [newLine('Witch’s brew')])], picks: [] }) => ({
  title: { bg: en, en },
  shortText: null,
  menu,
});

/** A Guest menu with nothing in it. */
const NOTHING_TO_SHOW = { ownGroups: [], signatureCocktails: [], classicCocktails: [], categories: [] };

describe('GET /public/special-night', () => {
  it('answers null, not an error, while no night is on, and only if checked back on every load', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/special-night');

    expectStatus(response, 200);
    expect(response.body).toBeNull();
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('answers the night that is on: its title, short text and Banner, and its menu as guests see it, each part as the regular menu writes it', async () => {
    const api = await createTestBackend();
    const { tarator, negroni, scotch } = await regularMenu(api);
    const halloween = await addSpecialNight(api, {
      ...HALLOWEEN,
      menu: {
        ownGroups: [
          { ...newGroup('Potions', [newLine('Witch’s brew', 800), { ...newLine('Blood moon'), hidden: true }]), servingSize: { bg: '50 ml', en: '50 ml' } },
          newGroup('Hidden only', [{ ...newLine('Ghost'), hidden: true }]),
        ],
        picks: [categoryPick(scotch.id), cocktailPick(negroni.id), cocktailPick(tarator.id, 800)],
      },
    });
    const publicCocktails = (await api.get('/public/cocktails')).body;
    const publicScotch = (await api.get('/public/categories')).body.spirits[0];

    expectStatus(await switchOn(api, halloween.id), 204);

    expect(await nightGuestsSee(api)).toEqual({
      title: HALLOWEEN.title,
      shortText: HALLOWEEN.shortText,
      banner: halloween.banner,
      menu: {
        ownGroups: [
          { id: halloween.menu.ownGroups[0]!.id, name: { bg: 'Potions', en: 'Potions' }, servingSize: { bg: '50 ml', en: '50 ml' }, items: [{ name: { bg: 'Witch’s brew', en: 'Witch’s brew' }, note: null, price: 800 }] },
        ],
        signatureCocktails: [{ ...publicCocktails.find((c: { slug: string }) => c.slug === 'tarator'), price: 800 }],
        classicCocktails: [publicCocktails.find((c: { slug: string }) => c.slug === 'negroni')],
        categories: [publicScotch],
      },
    });
    expect(await titlesOn(api)).toEqual(['Halloween']);
  });
});

describe('the switching routes', () => {
  it.each(['/admin/special-nights/some-id/on', '/admin/special-nights/some-id/off'])('refuse POST %s without a Session with 401 LOGIN_REQUIRED', async (path) => {
    const api = await createTestBackend();

    const response = await api.post(path);

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
  });

  it.each(['on', 'off'])('answer an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND (%s)', async (way) => {
    const api = await createTestBackend();

    const response = await (way === 'on' ? switchOn : switchOff)(api, 'no-such-night');

    expectStatus(response, 404);
    expect(response.body.code).toBe('SPECIAL_NIGHT_NOT_FOUND');
  });
});

describe('one night on at a time', () => {
  it('switching on another night while one is on swaps them: the other is on, the first is off', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    const newYear = await addSpecialNight(api, night('New Year'));
    expectStatus(await switchOn(api, halloween.id), 204);

    expectStatus(await switchOn(api, newYear.id), 204);

    expect(await titlesOn(api)).toEqual(['New Year']);
    expect((await nightGuestsSee(api)).title.en).toBe('New Year');
  });

  it('switching on the night that is on leaves it on', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    expectStatus(await switchOn(api, halloween.id), 204);

    expect(await titlesOn(api)).toEqual(['Halloween']);
  });

  it('a swap is one change: however the reads fall among the swaps, each sees exactly one night on, never two and never none', async () => {
    const { api, authorization } = await asAdmin();
    const nights = [await addSpecialNight(api, night('Halloween')), await addSpecialNight(api, night('New Year'))];
    expectStatus(await switchOn(api, nights[0]!.id), 204);
    // one Session for all of them: logins sent all at once would trip the failed-login limit
    const swapTo = (id: string) => api.post(`/admin/special-nights/${id}/on`).set('Authorization', authorization);
    const onInTheList = async () => {
      const listed: AdminSpecialNight[] = (await api.get('/admin/special-nights').set('Authorization', authorization)).body;
      return listed.filter((one) => one.on).map((one) => one.title.en);
    };
    const onForGuests = async () => {
      const on = (await api.get('/public/special-night')).body;
      return on === null ? [] : [on.title.en];
    };

    const swaps = Array.from({ length: 12 }, (_, i) => swapTo(nights[(i + 1) % 2]!.id));
    const reads = Array.from({ length: 24 }, (_, i) => (i % 2 ? onInTheList() : onForGuests()));
    const [swapped, seen] = await Promise.all([Promise.all(swaps), Promise.all(reads)]);

    swapped.forEach((response) => expectStatus(response, 204));
    for (const titles of seen) expect(titles).toHaveLength(1);
  });

  it('a copy of the night that is on is off', async () => {
    const { api, authorization } = await asAdmin();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    const copy = await api.post(`/admin/special-nights/${halloween.id}/duplicate`).set('Authorization', authorization);

    expectStatus(copy, 201);
    expect(copy.body.on).toBe(false);
    expect(await titlesOn(api)).toEqual(['Halloween']);
  });
});

describe('switching off', () => {
  it('leaves no night on, and guests the regular menu', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    expectStatus(await switchOff(api, halloween.id), 204);

    expect(await titlesOn(api)).toEqual([]);
    expect(await nightGuestsSee(api)).toBeNull();
  });

  it('a night that is not the one on leaves the one on as it is', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    const newYear = await addSpecialNight(api, night('New Year'));
    expectStatus(await switchOn(api, newYear.id), 204);

    expectStatus(await switchOff(api, halloween.id), 204);

    expect(await titlesOn(api)).toEqual(['New Year']);
  });
});

describe('a night with nothing on its menu', () => {
  it('can’t be switched on: 409 SPECIAL_NIGHT_MENU_EMPTY, and the night on stays on', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    const draft = await addSpecialNight(api, night('Draft', { ownGroups: [newGroup('Potions', [])], picks: [] }));
    expectStatus(await switchOn(api, halloween.id), 204);

    const response = await switchOn(api, draft.id);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'SPECIAL_NIGHT_MENU_EMPTY', message: expect.any(String) });
    expect(await titlesOn(api)).toEqual(['Halloween']);
  });

  it('can be switched on with a line guests don’t see, its own hidden one or a pick of a hidden Cocktail: guests see its Banner and title, and an empty menu', async () => {
    const api = await createTestBackend();
    const hiddenTarator = await addCocktail(api, { ...TARATOR, hidden: true });
    const ownHidden = await addSpecialNight(api, night('Own hidden', { ownGroups: [newGroup('Potions', [{ ...newLine('Ghost'), hidden: true }])], picks: [] }));
    const pickedHidden = await addSpecialNight(api, night('Picked hidden', { ownGroups: [], picks: [cocktailPick(hiddenTarator.id)] }));

    expectStatus(await switchOn(api, ownHidden.id), 204);
    expectStatus(await switchOn(api, pickedHidden.id), 204);

    expect(await nightGuestsSee(api)).toEqual({
      title: { bg: 'Picked hidden', en: 'Picked hidden' },
      shortText: null,
      banner: pickedHidden.banner,
      menu: NOTHING_TO_SHOW,
    });
  });

  it('can’t be switched on when its only Pick is of something gone from the regular menu (a drop that failed half-way)', async () => {
    const db = await freshDatabase();
    const { api, authorization } = await asAdmin({ db });
    const negroni = await addCocktail(api, NEGRONI);
    const party = await addSpecialNight(api, night('Party', { ownGroups: [], picks: [cocktailPick(negroni.id)] }));
    // the database refuses to save Party, as a server may fail half-way through the drop
    await db.command({ collMod: 'specialNights', validator: { 'title.en': { $ne: 'Party' } } });
    expectStatus(await api.delete(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), 500);
    await db.command({ collMod: 'specialNights', validator: {} });
    expect((await adminSpecialNightList(api))[0]!.menu.picks, 'it still names the Negroni').toEqual([cocktailPick(negroni.id)]);

    const response = await switchOn(api, party.id);

    expectStatus(response, 409);
    expect(response.body.code).toBe('SPECIAL_NIGHT_MENU_EMPTY');
    expect(await titlesOn(api)).toEqual([]);
  });
});

describe('the night that is on', () => {
  it('can’t be deleted: 409 SPECIAL_NIGHT_ON, and it stays, on; switched off, it can', async () => {
    const { api, authorization } = await asAdmin();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    const refused = await api.delete(`/admin/special-nights/${halloween.id}`).set('Authorization', authorization);

    expectStatus(refused, 409);
    expect(refused.body).toEqual({ code: 'SPECIAL_NIGHT_ON', message: expect.any(String) });
    expect(await titlesOn(api)).toEqual(['Halloween']);
    expect((await fetchPhoto(api, halloween.banner)).status, 'its Banner is still served').toBe(200);

    expectStatus(await switchOff(api, halloween.id), 204);
    expectStatus(await api.delete(`/admin/special-nights/${halloween.id}`).set('Authorization', authorization), 204);
  });

  it('can be changed, and guests see the change at once', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    const response = await putSpecialNight(api, halloween.id, { ...asSent(halloween), title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' } });

    expectStatus(response, 200);
    expect(response.body.on).toBe(true);
    expect((await nightGuestsSee(api)).title).toEqual({ bg: 'Хелоуин 2026', en: 'Halloween 2026' });
  });

  it('can’t be saved with nothing on its menu: 409 SPECIAL_NIGHT_MENU_EMPTY, in the words switching on uses, and it stays as it was; a night that is off can', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    const newYear = await addSpecialNight(api, night('New Year'));
    const draft = await addSpecialNight(api, night('Draft', EMPTY_MENU));
    const switchingOnRefused = await switchOn(api, draft.id);
    expectStatus(await switchOn(api, halloween.id), 204);
    const before = await adminSpecialNightList(api);

    const refused = await putSpecialNight(api, halloween.id, { ...asSent(halloween), menu: EMPTY_MENU });

    expectStatus(refused, 409);
    expect(refused.body).toEqual(switchingOnRefused.body);
    expect(await adminSpecialNightList(api), 'as it was').toEqual(before);
    expectStatus(await putSpecialNight(api, newYear.id, { ...asSent(newYear), menu: EMPTY_MENU }), 200);
  });

  it('stays on when deleting a Cocktail empties its menu, and guests see its Banner and title with an empty menu', async () => {
    const { api, authorization } = await asAdmin();
    const tarator = await addCocktail(api, TARATOR);
    const halloween = await addSpecialNight(api, night('Halloween', { ownGroups: [], picks: [cocktailPick(tarator.id, 800)] }));
    expectStatus(await switchOn(api, halloween.id), 204);

    expectStatus(await api.delete(`/admin/cocktails/${tarator.id}`).set('Authorization', authorization), 204);

    expect(await titlesOn(api)).toEqual(['Halloween']);
    expect((await nightGuestsSee(api)).menu).toEqual(NOTHING_TO_SHOW);
  });
});
