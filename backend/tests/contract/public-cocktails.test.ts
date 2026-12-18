// Seam: the HTTP API of the fully composed backend. Guests get the cocktails from GET /public/cocktails, without a
// token: the ones that aren't hidden, the Signature ones by position and then the Classic ones by theirs, each with
// its kind (`signature`) and what the menu card or row, the home page carousel and the cocktail index show. Featured
// ones are the carousel's, which shows each one's photo, slogan and description. The Cocktails are added the way the
// admin panel adds them.
import { describe, expect, it } from 'vitest';
import { addCocktail, addFeaturedCocktail, classicAt, cocktailAt, NEGRONI, TARATOR } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { createTestBackend, logInAsAdmin } from '../support/test-backend.ts';

const slugsIn = (body: { slug: string }[]) => body.map((cocktail) => cocktail.slug);

describe('GET /public/cocktails', () => {
  it('gives an empty list before any Cocktails are added', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body).toEqual([]);
  });

  it('gives each Cocktail what guests see, its photo and id included: no position or hidden flag', async () => {
    const api = await createTestBackend();
    const added = await addFeaturedCocktail(api, TARATOR);

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body).toEqual([
      {
        id: added.id,
        slug: 'tarator',
        name: 'Tarator',
        signature: true,
        slogan: { bg: 'Тараторът е студена супа.', en: 'Tarator is a cold cucumber soup.' },
        description: {
          bg: 'Нашият е в чаша: водка, Скинос, лимон и битер, с краставица, копър и пекан отгоре.',
          en: 'Ours comes in a glass: vodka, Skinos, lemon and bitters, topped with cucumber, dill and a pecan.',
        },
        ingredients: { bg: 'водка, Скинос, лимон, битер', en: 'vodka, Skinos, lemon, bitters' },
        baseSpirit: 'vodka',
        volumeMl: 280,
        price: 1000,
        accentColour: 'garden',
        featured: true,
        photo: {
          path: expect.stringMatching(/^photos\/[0-9a-f-]{36}\.webp$/),
          width: 800,
          height: 800,
          alt: { bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' },
        },
      },
    ]);
  });

  it('gives each Cocktail the id the admin panel knows it by: the happy hour keys its discounts by it (#65)', async () => {
    const api = await createTestBackend();
    const added = await addCocktail(api, TARATOR);

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body.map((cocktail: { id: string }) => cocktail.id)).toEqual([added.id]);
  });

  it('gives a Classic cocktail as one, with no photo, slogan, description or accent colour', async () => {
    const api = await createTestBackend();
    const added = await addCocktail(api, NEGRONI);

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body).toEqual([
      {
        id: added.id,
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
      },
    ]);
  });

  it('gives the Signature cocktails by their positions, then the Classic ones by theirs, each kind in its own order', async () => {
    const api = await createTestBackend();
    await addCocktail(api, classicAt('martini', 2));
    await addCocktail(api, cocktailAt('machree', 2));
    await addCocktail(api, classicAt('negroni', 1));
    await addCocktail(api, cocktailAt('tarator', 1));

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body.map((cocktail: { slug: string; signature: boolean }) => [cocktail.slug, cocktail.signature])).toEqual([
      ['tarator', true],
      ['machree', true],
      ['negroni', false],
      ['martini', false],
    ]);
  });

  it("gives them by position, the bar's chosen order for the menu and the carousel alike", async () => {
    const api = await createTestBackend();
    await addCocktail(api, cocktailAt('fridge', 13));
    await addCocktail(api, cocktailAt('tarator', 1));
    await addCocktail(api, cocktailAt('machree', 2));

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(slugsIn(response.body)).toEqual(['tarator', 'machree', 'fridge']);
  });

  it('leaves hidden Cocktails out', async () => {
    const api = await createTestBackend();
    await addCocktail(api, cocktailAt('tarator', 1));
    await addCocktail(api, cocktailAt('machree', 2, { hidden: true }));
    await addCocktail(api, cocktailAt('mucho', 3));
    await addCocktail(api, classicAt('negroni', 1, { hidden: true }));

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(slugsIn(response.body)).toEqual(['tarator', 'mucho']);
  });

  it('says which are featured, for the home page carousel', async () => {
    const api = await createTestBackend();
    await addFeaturedCocktail(api, cocktailAt('tarator', 1));
    await addCocktail(api, cocktailAt('machree', 2));

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body.map((cocktail: { featured: boolean }) => cocktail.featured)).toEqual([true, false]);
  });

  it("shows an Admin's edit on the next load: a Cocktail hidden is gone", async () => {
    const api = await createTestBackend();
    const { id } = await addCocktail(api, TARATOR);
    const edit = await api
      .put(`/admin/cocktails/${id}`)
      .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
      .send({ ...TARATOR, hidden: true });
    expectStatus(edit, 200);

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.body).toEqual([]);
  });

  it('lets a browser keep the list only if it checks back on every load, like every public answer', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/cocktails');

    expectStatus(response, 200);
    expect(response.headers['cache-control']).toBe('no-cache');
  });
});
