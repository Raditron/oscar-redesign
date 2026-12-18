// Seam: a fully composed backend, started on a database made to look as it did before #58: Cocktails stored, each on
// one of the seven base spirits the code used to list, and no `baseSpirits` collection. There is no migration to run by
// hand: a backend adds the list the bar starts from as it starts, to a database that has no base spirit (the live
// database on its first start after the deploy too). Nothing about the Cocktails may change, since the site from before
// #58 (its chips written in its pages) may be reading them. The Cocktails are written straight into the database, as
// no request can store what an older backend stored; everything is then read over HTTP only.
import { describe, expect, it } from 'vitest';
import { adminBaseSpiritList, publicBaseSpiritNames, STARTING_BASE_SPIRITS } from '../support/base-spirits.ts';
import { expectStatus } from '../support/expect-status.ts';
import { asAdmin, createTestBackend, freshDatabase } from '../support/test-backend.ts';

/** The Negroni as a backend before #58 stored it: a Classic on gin, with no photo. */
const NEGRONI_BEFORE_58 = {
  _id: 'the-negroni',
  slug: 'negroni',
  name: 'Negroni',
  signature: false,
  slogan: null,
  description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin',
  volumeMl: 120,
  priceCents: 900,
  accentColour: null,
  featured: false,
  hidden: false,
  position: 1,
  photo: null,
};

/** The Negroni as guests got it before #58, written out by hand: the same after it, but for the id #65 added. */
const NEGRONI_FOR_GUESTS = {
  id: 'the-negroni',
  slug: 'negroni',
  name: 'Negroni',
  signature: false,
  slogan: null,
  description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin',
  volumeMl: 120,
  price: 900,
  accentColour: null,
  featured: false,
  photo: null,
};

/** A database as it was before #58, holding `cocktails` and no base spirit. */
async function databaseBefore58(...cocktails: object[]) {
  const db = await freshDatabase();
  if (cocktails.length > 0) await db.collection<{ _id: string }>('cocktails').insertMany(cocktails as { _id: string }[]);
  return db;
}

const NAMES = STARTING_BASE_SPIRITS.map((spirit) => spirit.name.en);

describe('a backend started on a database from before #58', () => {
  it('adds the seven base spirits the bar starts with, as guests and the admin panel read them', async () => {
    const { api } = await asAdmin({ db: await databaseBefore58(NEGRONI_BEFORE_58) });

    const guests = await api.get('/public/base-spirits');

    expectStatus(guests, 200);
    expect(guests.body).toEqual(STARTING_BASE_SPIRITS);
    expect(await adminBaseSpiritList(api)).toEqual(STARTING_BASE_SPIRITS.map((spirit, index) => ({ ...spirit, position: index + 1 })));
  });

  it('serves every stored Cocktail as it did, on the base spirit it named', async () => {
    const api = await createTestBackend({ db: await databaseBefore58(NEGRONI_BEFORE_58, { ...NEGRONI_BEFORE_58, _id: 'the-daiquiri', slug: 'daiquiri', baseSpirit: 'rum', position: 2 }) });

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body).toEqual([NEGRONI_FOR_GUESTS, { ...NEGRONI_FOR_GUESTS, id: 'the-daiquiri', slug: 'daiquiri', baseSpirit: 'rum' }]);
  });

  it('serves a stored Cocktail on a base spirit the list doesn\'t have, too: a Cocktail\'s base is never checked as it is read', async () => {
    const { api, authorization } = await asAdmin({ db: await databaseBefore58({ ...NEGRONI_BEFORE_58, baseSpirit: 'mezcal' }) });

    const guests = await api.get('/public/cocktails');
    const admin = await api.get('/admin/cocktails').set('Authorization', authorization);

    expect(guests.body).toEqual([{ ...NEGRONI_FOR_GUESTS, baseSpirit: 'mezcal' }]);
    expect(admin.body).toMatchObject([{ id: 'the-negroni', baseSpirit: 'mezcal' }]);
  });

  it('adds them to an empty database too: a backend never starts with no base spirit', async () => {
    const api = await createTestBackend({ db: await databaseBefore58() });

    expect(await publicBaseSpiritNames(api)).toEqual(NAMES);
  });

  it('adds each of them once when several backends start on it at the same moment', async () => {
    const db = await databaseBefore58(NEGRONI_BEFORE_58);

    const [api] = await Promise.all([1, 2, 3, 4].map(() => createTestBackend({ db })));

    expect(await publicBaseSpiritNames(api!)).toEqual(NAMES);
  });
});

describe('a backend started on a database that has base spirits', () => {
  it('adds nothing: one the Admin deleted stays gone, and one renamed keeps its name', async () => {
    const db = await databaseBefore58();
    const { api, authorization } = await asAdmin({ db });
    expectStatus(await api.delete('/admin/base-spirits/soju').set('Authorization', authorization), 204);
    const renamed = { name: { bg: 'Уиски', en: 'Whisky' }, position: 2 };
    expectStatus(await api.put('/admin/base-spirits/whiskey').set('Authorization', authorization).send(renamed), 200);

    const restarted = await createTestBackend({ db });

    expect(await publicBaseSpiritNames(restarted)).toEqual(['Vodka', 'Whisky', 'Rum', 'Tequila', 'Gin', 'Cognac']);
  });

  it('adds the seven again, as accepted, once an Admin has deleted every one (with no Cocktail on any)', async () => {
    const db = await databaseBefore58();
    const { api, authorization } = await asAdmin({ db });
    for (const { id } of STARTING_BASE_SPIRITS) expectStatus(await api.delete(`/admin/base-spirits/${id}`).set('Authorization', authorization), 204);
    expect(await publicBaseSpiritNames(api)).toEqual([]);

    const restarted = await createTestBackend({ db });

    expect(await publicBaseSpiritNames(restarted)).toEqual(NAMES);
  });
});
