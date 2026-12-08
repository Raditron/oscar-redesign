// Seam: the HTTP API of the fully composed backend. A Special night may show the regular menu too, under its own (#59):
// a switch an Admin ticks in the night's form, saved with the night, off unless ticked. While it is on, the night counts
// as having a menu, so it may be switched On with nothing of its own; and guests get the regular menu under the night's
// own, in the very words GET /public/cocktails and GET /public/categories write it, live, less what the night picks.
//
// The backend deploys on every push to main, but the site and its admin panel go up by FTP later, maybe days later: so
// the admin panel from before #59 saves nights against this backend. It doesn't know the switch, and its Saves must
// never change it: a change without it keeps what the night has, a new night without it is off.
import { describe, expect, it } from 'vitest';
import { addCategory, categoryAt, newItem } from '../support/categories.ts';
import { addCocktail, classicAt, cocktailAt, editCocktail, asSent as cocktailAsSent } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { addSection, NUTS, STARTING_SECTIONS } from '../support/sections.ts';
import {
  addRegularMenu,
  addSpecialNight,
  adminSpecialNightList,
  asSent,
  asSentBefore59,
  categoryPick,
  cocktailPick,
  HALLOWEEN,
  nightGuestsSee,
  postSpecialNight,
  previewNight,
  putSpecialNight,
  switchOn,
  withBanner,
} from '../support/special-nights.ts';
import { createTestBackend, logInAsAdmin, type TestApi } from '../support/test-backend.ts';

/** Halloween, showing the regular menu under its own. */
const HALLOWEEN_WITH_THE_REGULAR_MENU = { ...HALLOWEEN, showsRegularMenu: true };

/** A thing guests read by its slug. */
type Slugged = { readonly slug: string };

/** What GET /public/categories answers (#60): the Sections, each with its Categories, and the old keys by Section id. */
type CategoriesGuestsSee = Record<'shots' | 'sets' | 'spirits', Slugged[]> & {
  sections: (Slugged & { id: string; categories: Slugged[] })[];
};

/** The regular menu as guests read it with no night on: GET /public/cocktails and GET /public/categories, as they answer. */
async function regularMenuGuestsSee(api: TestApi) {
  const [cocktails, categories] = await Promise.all([api.get('/public/cocktails'), api.get('/public/categories')]);
  return { cocktails: cocktails.body, categories: categories.body };
}

/** That menu less the Cocktails and the Categories with the slugs given: out of every Section, and out of the old keys. */
function without({ cocktails, categories }: { cocktails: Slugged[]; categories: CategoriesGuestsSee }, ...slugs: string[]) {
  const kept = (one: Slugged) => !slugs.includes(one.slug);
  return {
    cocktails: cocktails.filter(kept),
    categories: {
      shots: categories.shots.filter(kept),
      sets: categories.sets.filter(kept),
      spirits: categories.spirits.filter(kept),
      sections: categories.sections.map((section) => ({ ...section, categories: section.categories.filter(kept) })),
    },
  };
}

/** Each Section's id, with the slugs of its Categories. */
const sectionSlugs = (categories: CategoriesGuestsSee) =>
  categories.sections.map((section) => [section.id, section.categories.map((category) => category.slug)]);

describe('the switch in the admin panel', () => {
  it('is saved with a new night, and answered and listed with it', async () => {
    const api = await createTestBackend();

    const added = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);

    expect(added.showsRegularMenu).toBe(true);
    expect((await adminSpecialNightList(api)).map((night) => night.showsRegularMenu)).toEqual([true]);
  });

  it('is off for a new night sent without it, as the admin panel from before #59 sends one', async () => {
    const api = await createTestBackend();

    const added = await addSpecialNight(api, HALLOWEEN);

    expect(added.showsRegularMenu).toBe(false);
  });

  it('is changed by a Save that sends it, on and off again', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN);

    const switchedOn = await putSpecialNight(api, night.id, { ...asSent(night), showsRegularMenu: true });
    expectStatus(switchedOn, 200);
    expect(switchedOn.body.showsRegularMenu).toBe(true);

    const switchedOff = await putSpecialNight(api, night.id, { ...asSent(switchedOn.body), showsRegularMenu: false });
    expectStatus(switchedOff, 200);
    expect(switchedOff.body.showsRegularMenu).toBe(false);
  });

  it('is kept by a change sent without it, as the admin panel from before #59 sends one, as JSON or with a new Banner', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);

    const renamed = await putSpecialNight(api, night.id, { ...asSentBefore59(night), title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' } });
    expectStatus(renamed, 200);
    expect(renamed.body).toMatchObject({ title: { en: 'Halloween 2026' }, showsRegularMenu: true });

    const { alt: _alt, ...details } = asSentBefore59(renamed.body);
    const request = api.put(`/admin/special-nights/${night.id}`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
    const newBanner = await withBanner(request, details);
    expectStatus(newBanner, 200);
    expect(newBanner.body.banner.path).not.toBe(night.banner.path);
    expect(newBanner.body.showsRegularMenu).toBe(true);
  });

  it('is refused when it isn’t true or false, naming it', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN);

    expectValidationFailed(await putSpecialNight(api, night.id, { ...asSent(night), showsRegularMenu: 'yes' }), ['showsRegularMenu']);
    expectValidationFailed(await postSpecialNight(api, { ...HALLOWEEN, showsRegularMenu: null }), ['showsRegularMenu']);
  });

  it('is copied by Duplicate', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);

    const copy = await api.post(`/admin/special-nights/${night.id}/duplicate`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`);

    expectStatus(copy, 201);
    expect(copy.body.showsRegularMenu).toBe(true);
  });
});

describe('the night guests see, GET /public/special-night', () => {
  it('carries no regular menu while the night shows only its own', async () => {
    const api = await createTestBackend();
    const { tarator } = await addRegularMenu(api);
    const night = await addSpecialNight(api, { ...HALLOWEEN, menu: { ownGroups: [], picks: [cocktailPick(tarator.id)] } });
    expectStatus(await switchOn(api, night.id), 204);

    expect((await nightGuestsSee(api)).menu.regular).toBeNull();
  });

  it('carries the regular menu under its own, in the words of GET /public/cocktails and GET /public/categories, less what the night picks', async () => {
    const api = await createTestBackend();
    const { tarator, negroni, scotch } = await addRegularMenu(api);
    await addCocktail(api, cocktailAt('blue', 2));
    await addCocktail(api, classicAt('daiquiri', 2));
    await addCategory(api, categoryAt('shots', 'classics', 1));
    await addCategory(api, categoryAt('spirits', 'gin', 1));
    const night = await addSpecialNight(api, {
      ...HALLOWEEN_WITH_THE_REGULAR_MENU,
      menu: { ownGroups: [], picks: [cocktailPick(tarator.id, 800), cocktailPick(negroni.id), categoryPick(scotch.id)] },
    });
    const regular = await regularMenuGuestsSee(api);
    expectStatus(await switchOn(api, night.id), 204);

    const { menu } = await nightGuestsSee(api);

    expect(menu.regular).toEqual(without(regular, 'tarator', 'negroni', 'whisky'));
    expect(menu.regular.cocktails.map((c: Slugged) => c.slug)).toEqual(['blue', 'daiquiri']);
    expect(sectionSlugs(menu.regular.categories)).toEqual([['shots', ['classics']], ['sets', []], ['spirits', ['gin']]]);
    expect(menu.regular.categories).toMatchObject({ shots: [{ slug: 'classics' }], sets: [], spirits: [{ slug: 'gin' }] });
    // a picked Cocktail shows once, in the night's own part, at its Night price
    expect(menu.signatureCocktails.map((c: Slugged & { price: number }) => [c.slug, c.price])).toEqual([['tarator', 800]]);
    expect(menu.classicCocktails.map((c: Slugged) => c.slug)).toEqual(['negroni']);
    expect(menu.categories.map((c: Slugged) => c.slug)).toEqual(['whisky']);
  });

  it('carries every Section in the words of GET /public/categories, one an Admin added too, less the Categories the night picks (#60)', async () => {
    const api = await createTestBackend();
    const { scotch } = await addRegularMenu(api);
    const nuts = await addSection({ api, section: NUTS });
    await addCategory(api, categoryAt(nuts.id, 'cashews', 1));
    await addCategory(api, categoryAt(nuts.id, 'almonds', 2));
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);
    const picked = await addSpecialNight(api, { ...HALLOWEEN_WITH_THE_REGULAR_MENU, menu: { ownGroups: [], picks: [categoryPick(scotch.id)] } });
    const regular = await regularMenuGuestsSee(api);
    expectStatus(await switchOn(api, night.id), 204);

    expect((await nightGuestsSee(api)).menu.regular).toEqual(regular);
    expect(sectionSlugs(regular.categories)).toEqual([['shots', []], ['sets', []], ['spirits', ['whisky']], [nuts.id, ['cashews', 'almonds']]]);

    expectStatus(await switchOn(api, picked.id), 204);
    expect(sectionSlugs((await nightGuestsSee(api)).menu.regular.categories)).toEqual([['shots', []], ['sets', []], ['spirits', []], [nuts.id, ['cashews', 'almonds']]]);
  });

  it('leaves out what is hidden there, as the regular menu does', async () => {
    const api = await createTestBackend();
    const { tarator } = await addRegularMenu(api);
    await editCocktail(api, tarator.id, { ...cocktailAsSent(tarator), hidden: true });
    await addCategory(api, { ...categoryAt('spirits', 'gin', 1), items: [newItem('Tanqueray'), { ...newItem('Hendrick’s'), hidden: true }] });
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);
    expectStatus(await switchOn(api, night.id), 204);

    const { menu } = await nightGuestsSee(api);

    expect(menu.regular.cocktails.map((c: Slugged) => c.slug)).toEqual(['negroni']);
    expect(menu.regular.categories.spirits.find((c: Slugged) => c.slug === 'gin').items.map((i: { name: { en: string } }) => i.name.en)).toEqual(['Tanqueray']);
    expect(menu.regular).toEqual((await regularMenuGuestsSee(api)));
  });

  it('shows a change on the regular menu at the next read: nothing is copied', async () => {
    const api = await createTestBackend();
    const { negroni } = await addRegularMenu(api);
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);
    expectStatus(await switchOn(api, night.id), 204);

    await editCocktail(api, negroni.id, { ...cocktailAsSent(negroni), price: 1100 });
    await addCocktail(api, cocktailAt('blue', 2));

    const { menu } = await nightGuestsSee(api);
    expect(menu.regular.cocktails.map((c: Slugged & { price: number }) => [c.slug, c.price])).toEqual([['tarator', 1000], ['blue', 1000], ['negroni', 1100]]);
  });
});

describe('switching on, with the regular menu as the night’s whole menu', () => {
  it('a night with no line of its own and nothing picked, but the switch on, can be switched On: guests get its Banner, title and the regular menu', async () => {
    const api = await createTestBackend();
    await addRegularMenu(api);
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);
    const regular = await regularMenuGuestsSee(api);

    expectStatus(await switchOn(api, night.id), 204);

    const seen = await nightGuestsSee(api);
    expect(seen).toMatchObject({ title: HALLOWEEN.title, menu: { ownGroups: [], signatureCocktails: [], classicCocktails: [], categories: [] } });
    expect(seen.menu.regular).toEqual(regular);
  });

  it('counts the switch whatever the regular menu holds, even nothing', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN_WITH_THE_REGULAR_MENU);

    expectStatus(await switchOn(api, night.id), 204);
    const sections = STARTING_SECTIONS.map(({ position: _position, ...section }) => ({ ...section, categories: [] }));
    expect((await nightGuestsSee(api)).menu.regular).toEqual({ cocktails: [], categories: { shots: [], sets: [], spirits: [], sections } });
  });

  it('the night that is On may be saved with the switch alone, sent or kept, but not with neither: 409, in words that name the switch', async () => {
    const api = await createTestBackend();
    const { tarator } = await addRegularMenu(api);
    const night = await addSpecialNight(api, { ...HALLOWEEN, menu: { ownGroups: [], picks: [cocktailPick(tarator.id)] } });
    expectStatus(await switchOn(api, night.id), 204);
    const emptied = { ownGroups: [], picks: [] };

    const switchAlone = await putSpecialNight(api, night.id, { ...asSent(night), menu: emptied, showsRegularMenu: true });
    expectStatus(switchAlone, 200);
    expectStatus(await putSpecialNight(api, night.id, { ...asSentBefore59(switchAlone.body), title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' } }), 200);

    const neither = await putSpecialNight(api, night.id, { ...asSent(switchAlone.body), showsRegularMenu: false });
    expectStatus(neither, 409);
    expect(neither.body).toMatchObject({ code: 'SPECIAL_NIGHT_MENU_EMPTY', message: expect.stringMatching(/regular menu shown under it/) });
    expect((await adminSpecialNightList(api))[0]).toMatchObject({ showsRegularMenu: true, on: true });
  });

  it('a night with no line and the switch off is still refused, 409', async () => {
    const api = await createTestBackend();
    const night = await addSpecialNight(api, HALLOWEEN);

    const response = await switchOn(api, night.id);

    expectStatus(response, 409);
    expect(response.body.code).toBe('SPECIAL_NIGHT_MENU_EMPTY');
  });
});

describe('the night previewed, GET /admin/special-nights/:id/preview', () => {
  it('carries the regular menu as guests would see it, the switch on or off, the night on or not', async () => {
    const api = await createTestBackend();
    const { tarator } = await addRegularMenu(api);
    const night = await addSpecialNight(api, { ...HALLOWEEN_WITH_THE_REGULAR_MENU, menu: { ownGroups: [], picks: [cocktailPick(tarator.id)] } });
    const regular = await regularMenuGuestsSee(api);

    const previewed = await previewNight(api, night.id);
    expectStatus(previewed, 200);
    expect(previewed.body.menu.regular).toEqual(without(regular, 'tarator'));

    const switchedOff = await putSpecialNight(api, night.id, { ...asSent(night), showsRegularMenu: false });
    expectStatus(switchedOff, 200);
    expect((await previewNight(api, night.id)).body.menu.regular).toBeNull();
  });
});
