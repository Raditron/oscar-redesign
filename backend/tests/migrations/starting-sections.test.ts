// Seam: a fully composed backend, started on a database made to look as it did before #60: Categories stored, each in
// one of the three Sections the code used to list ('shots', 'sets', 'spirits'), a Special night that picks one and
// shows the regular menu under its own, and no `sections` collection. There is no migration to run by hand: a backend
// adds the three Sections the bar starts with as it starts, to a database that has none (the live database on its
// first start after the deploy too). Nothing guests read may change, since the site from before #60 may be reading it:
// GET /public/categories keeps its keys, and gains `sections`. The documents are written straight into the database,
// as no request can store what an older backend stored; everything is then read over HTTP only.
import { describe, expect, it } from 'vitest';
import { adminCategoryList } from '../support/categories.ts';
import { expectStatus } from '../support/expect-status.ts';
import { adminSectionList, publicSectionIds, STARTING_SECTIONS } from '../support/sections.ts';
import { switchOn } from '../support/special-nights.ts';
import { asAdmin, createTestBackend, freshDatabase } from '../support/test-backend.ts';

/** A MenuItem as a backend before #60 stored one, inside its Category. */
const storedItem = (id: string, name: string, priceCents: number | null, hidden = false) => ({
  id,
  name: { bg: name, en: name },
  note: null,
  priceCents,
  hidden,
});

/** The menu's Categories as a backend before #60 stored them: one in each of the three Sections, and a second spirit. */
const SHOTS_BEFORE_60 = {
  _id: 'the-shots',
  slug: 'shots',
  section: 'shots',
  name: { bg: 'Шотове', en: 'Shots' },
  servingSize: { bg: '25 ml', en: '25 ml' },
  position: 1,
  items: [storedItem('b52', 'B-52', 300)],
};
const SETS_BEFORE_60 = {
  _id: 'the-sets',
  slug: 'sets',
  section: 'sets',
  name: { bg: 'Сетове', en: 'Sets' },
  servingSize: null,
  position: 1,
  items: [storedItem('booster', 'Booster Dose', 1800)],
};
const WHISKY_BEFORE_60 = {
  _id: 'the-whisky',
  slug: 'whisky',
  section: 'spirits',
  name: { bg: 'Шотландско уиски', en: 'Scotch whisky' },
  servingSize: { bg: '50 ml', en: '50 ml' },
  position: 4,
  items: [storedItem('jura', 'Jura 10', 900), storedItem('averna', 'Averna', null), storedItem('loch', 'Loch Lomond', 700, true)],
};
const GIN_BEFORE_60 = {
  _id: 'the-gin',
  slug: 'gin',
  section: 'spirits',
  name: { bg: 'Джин', en: 'Gin' },
  servingSize: { bg: '50 ml', en: '50 ml' },
  position: 2,
  items: [storedItem('tanqueray', 'Tanqueray', 800)],
};

/** Halloween as a backend after #59 stored it: the regular menu under its own, and the gin picked. */
const HALLOWEEN_BEFORE_60 = {
  _id: 'the-halloween',
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: null,
  menu: { ownGroups: [], picks: [{ kind: 'category', id: 'the-gin', nightPriceCents: null }] },
  showsRegularMenu: true,
  banner: { file: 'banner.webp', width: 1920, height: 640, alt: { bg: 'Тикви на бара', en: 'Pumpkins on the bar' } },
};

/** The Categories as guests got them before #60, written out by hand: the same after it, but for the ids #65 added. */
const SHOTS_FOR_GUESTS = {
  id: 'the-shots',
  slug: 'shots',
  name: { bg: 'Шотове', en: 'Shots' },
  servingSize: { bg: '25 ml', en: '25 ml' },
  items: [{ id: 'b52', name: { bg: 'B-52', en: 'B-52' }, note: null, price: 300 }],
};
const SETS_FOR_GUESTS = {
  id: 'the-sets',
  slug: 'sets',
  name: { bg: 'Сетове', en: 'Sets' },
  servingSize: null,
  items: [{ id: 'booster', name: { bg: 'Booster Dose', en: 'Booster Dose' }, note: null, price: 1800 }],
};
const GIN_FOR_GUESTS = {
  id: 'the-gin',
  slug: 'gin',
  name: { bg: 'Джин', en: 'Gin' },
  servingSize: { bg: '50 ml', en: '50 ml' },
  items: [{ id: 'tanqueray', name: { bg: 'Tanqueray', en: 'Tanqueray' }, note: null, price: 800 }],
};
const WHISKY_FOR_GUESTS = {
  id: 'the-whisky',
  slug: 'whisky',
  name: { bg: 'Шотландско уиски', en: 'Scotch whisky' },
  servingSize: { bg: '50 ml', en: '50 ml' },
  items: [
    { id: 'jura', name: { bg: 'Jura 10', en: 'Jura 10' }, note: null, price: 900 },
    { id: 'averna', name: { bg: 'Averna', en: 'Averna' }, note: null, price: null },
  ],
};

/** GET /public/categories as the site from before #60 read it, for the four stored above. */
const OLD_KEYS_FOR_GUESTS = { shots: [SHOTS_FOR_GUESTS], sets: [SETS_FOR_GUESTS], spirits: [GIN_FOR_GUESTS, WHISKY_FOR_GUESTS] };

/** A database as it was before #60: the Categories and Special nights given, and no Section. */
async function databaseBefore60({ categories = [] as object[], nights = [] as object[] } = {}) {
  const db = await freshDatabase();
  if (categories.length > 0) await db.collection<{ _id: string }>('categories').insertMany(categories as { _id: string }[]);
  if (nights.length > 0) await db.collection<{ _id: string }>('specialNights').insertMany(nights as { _id: string }[]);
  return db;
}

const EVERY_CATEGORY = [WHISKY_BEFORE_60, SHOTS_BEFORE_60, GIN_BEFORE_60, SETS_BEFORE_60];
const STARTING_IDS = STARTING_SECTIONS.map((section) => section.id);

describe('a backend started on a database from before #60', () => {
  it('adds the three Sections the bar starts with, as the admin panel reads them', async () => {
    const { api } = await asAdmin({ db: await databaseBefore60({ categories: EVERY_CATEGORY }) });

    expect(await adminSectionList(api)).toEqual(STARTING_SECTIONS);
  });

  it('serves every stored Category to guests as it did, under the old keys, and in its Section', async () => {
    const api = await createTestBackend({ db: await databaseBefore60({ categories: EVERY_CATEGORY }) });

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body).toMatchObject(OLD_KEYS_FOR_GUESTS);
    expect(response.body.sections.map((section: { id: string; categories: unknown[] }) => [section.id, section.categories])).toEqual([
      ['shots', OLD_KEYS_FOR_GUESTS.shots],
      ['sets', OLD_KEYS_FOR_GUESTS.sets],
      ['spirits', OLD_KEYS_FOR_GUESTS.spirits],
    ]);
  });

  it('lists every stored Category in the admin panel as it did, each in the Section it was stored in', async () => {
    const { api } = await asAdmin({ db: await databaseBefore60({ categories: EVERY_CATEGORY }) });

    const list = await adminCategoryList(api);

    expect(list.map((category) => [category.id, category.section])).toEqual([
      ['the-shots', 'shots'],
      ['the-sets', 'sets'],
      ['the-gin', 'spirits'],
      ['the-whisky', 'spirits'],
    ]);
    expect(list[3]?.items.map((item) => [item.id, item.price, item.hidden])).toEqual([['jura', 900, false], ['averna', null, false], ['loch', 700, true]]);
  });

  it('serves a stored Special night as it did: its picked Category, and the regular menu under it, less the pick', async () => {
    const { api } = await asAdmin({ db: await databaseBefore60({ categories: EVERY_CATEGORY, nights: [HALLOWEEN_BEFORE_60] }) });
    expectStatus(await switchOn(api, 'the-halloween'), 204);

    const response = await api.get('/public/special-night');

    expectStatus(response, 200);
    expect(response.body.menu.categories).toEqual([GIN_FOR_GUESTS]);
    expect(response.body.menu.regular.categories).toMatchObject({ ...OLD_KEYS_FOR_GUESTS, spirits: [WHISKY_FOR_GUESTS] });
    expect(response.body.menu.regular.categories.sections.map((section: { id: string }) => section.id)).toEqual(STARTING_IDS);
  });

  it('serves the menu with a stored Category whose Section is gone left off it, and lists that Category last in the admin panel', async () => {
    const stray = { ...GIN_BEFORE_60, _id: 'the-cashews', slug: 'cashews', section: 'nuts' };
    const { api } = await asAdmin({ db: await databaseBefore60({ categories: [SHOTS_BEFORE_60, stray] }) });

    const guests = await api.get('/public/categories');

    expectStatus(guests, 200);
    expect(guests.body).toMatchObject({ shots: [SHOTS_FOR_GUESTS], sets: [], spirits: [] });
    expect(guests.body.sections.flatMap((section: { categories: { slug: string }[] }) => section.categories.map((c) => c.slug))).toEqual(['shots']);
    expect((await adminCategoryList(api)).map((category) => category.id)).toEqual(['the-shots', 'the-cashews']);
  });

  it('adds them to an empty database too: a backend never starts with no Section', async () => {
    const api = await createTestBackend({ db: await databaseBefore60() });

    expect(await publicSectionIds(api)).toEqual(STARTING_IDS);
  });

  it('adds each of them once when several backends start on it at the same moment', async () => {
    const db = await databaseBefore60({ categories: EVERY_CATEGORY });

    const [api] = await Promise.all([1, 2, 3, 4].map(() => createTestBackend({ db })));

    expect(await publicSectionIds(api!)).toEqual(STARTING_IDS);
  });
});

describe('a backend started on a database that has Sections', () => {
  it('adds nothing: one the Admin deleted stays gone, and one renamed keeps its name', async () => {
    const db = await databaseBefore60();
    const { api, authorization } = await asAdmin({ db });
    expectStatus(await api.delete('/admin/sections/sets').set('Authorization', authorization), 204);
    const renamed = { ...STARTING_SECTIONS[0], name: { bg: 'Шотчета', en: 'Shooters' } };
    expectStatus(await api.put('/admin/sections/shots').set('Authorization', authorization).send({ ...renamed, id: undefined }), 200);

    const restarted = await createTestBackend({ db });

    const { sections } = (await restarted.get('/public/categories')).body;
    expect(sections.map((section: { id: string; name: { en: string } }) => [section.id, section.name.en])).toEqual([
      ['shots', 'Shooters'],
      ['spirits', 'Spirits'],
    ]);
  });

  it('adds the three again, as accepted, once an Admin has deleted every one (with no Category in any)', async () => {
    const db = await databaseBefore60();
    const { api, authorization } = await asAdmin({ db });
    for (const id of STARTING_IDS) expectStatus(await api.delete(`/admin/sections/${id}`).set('Authorization', authorization), 204);
    expect(await publicSectionIds(api)).toEqual([]);

    const restarted = await createTestBackend({ db });

    expect(await publicSectionIds(restarted)).toEqual(STARTING_IDS);
  });
});

describe('a stored Section that breaks a rule', () => {
  /** Nuts as a backend stores a Section, changed as `changes` say. */
  const storedNuts = (changes: object) => ({
    _id: 'the-nuts',
    slug: 'nuts',
    name: { bg: 'Ядки', en: 'Nuts' },
    description: null,
    look: 'list',
    position: 4,
    ...changes,
  });

  it.each([
    // a reserved id added after the Section was saved: why reserved-page-ids.ts asks to check the stored slugs first
    ['a slug the menu page now uses for a part of its own', { slug: 'menu-sections' }],
    ['a description of more than 300 characters', { description: { bg: 'я'.repeat(301), en: 'Nuts.' } }],
  ])('is never read as one, with %s: a backend won’t start on it, and names it', async (_case, changes) => {
    const db = await databaseBefore60();
    await db.collection<{ _id: string }>('sections').insertOne(storedNuts(changes) as { _id: string });

    // it reads every Section as it starts, to add the starting ones when there is none
    await expect(createTestBackend({ db })).rejects.toThrow(/the-nuts/);
  });

  it('is never read as one once a backend is up: the menu answers 500, and the backend logs which', async () => {
    const db = await databaseBefore60();
    await db.collection<{ _id: string }>('sections').insertOne(storedNuts({}) as { _id: string });
    const logged: string[] = [];
    const logger = { error: (message: string, error: unknown) => void logged.push(`${message}: ${error instanceof Error ? error.message : error}`) };
    const { api } = await asAdmin({ db, logger });
    await db.collection<{ _id: string }>('sections').updateOne({ _id: 'the-nuts' }, { $set: { slug: 'menu-sections' } });

    const response = await api.get('/public/categories');

    expectStatus(response, 500);
    expect(response.body).toEqual({ code: 'INTERNAL_ERROR', message: expect.any(String) });
    expect(logged.join('\n')).toContain('the-nuts');
  });
});
