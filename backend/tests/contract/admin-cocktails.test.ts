// Seam: the HTTP API of the fully composed backend. The admin panel lists, adds, edits and deletes Cocktails under
// /admin/cocktails, with the token from a login. A Cocktail is a Signature cocktail (a photo card, with a slogan, a
// description and an accent colour, and the one kind that can be featured) or a Classic (one row of the menu's
// classics list, with no photo). A Signature cocktail always has a photo, so a new one comes with it: its details and
// its photo in one form upload. A Classic is sent as JSON. The base spirit is one on the list the Admin keeps (#58;
// base-spirits.test.ts has the rest of it), the accent colour comes from a closed list, the slug is unique among the
// Cocktails, the price crosses the API as whole euro cents and the volume as whole millilitres. Each kind has its own
// order. The photo's own routes are in admin-cocktail-photos.test.ts.
import { describe, expect, it } from 'vitest';
import {
  addCocktail,
  addFeaturedCocktail,
  adminCocktailList,
  asSent,
  classicAt,
  cocktailAt,
  NEGRONI,
  postCocktail,
  TARATOR,
  TARATOR_ALT,
  withPhoto,
} from '../support/cocktails.ts';
import { STARTING_BASE_SPIRITS } from '../support/base-spirits.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { asAdmin } from '../support/test-backend.ts';

// Written out here, from the design's drink colours, rather than taken from the domain.
const ACCENT_COLOURS = ['garden', 'curacao', 'berry', 'hibiscus', 'amber', 'champagne'];

/** The photo the tests send with a Signature cocktail, as the backend gives it back: a small JPEG, kept as WebP. */
const SMALL_PHOTO = { path: expect.stringMatching(/^photos\/[0-9a-f-]{36}\.webp$/), width: 800, height: 800, alt: TARATOR_ALT };

describe('POST /admin/cocktails', () => {
  it('adds a Signature cocktail with its photo, in one form upload, and answers 201 with it: its new id, every detail as sent, and its photo', async () => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, TARATOR);

    expectStatus(response, 201);
    expect(response.body).toEqual({ id: expect.any(String), ...TARATOR, photo: SMALL_PHOTO });
  });

  it('adds a Signature cocktail featured at once, since it comes with its photo', async () => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, { ...TARATOR, featured: true });

    expectStatus(response, 201);
    expect(response.body).toMatchObject({ featured: true, photo: SMALL_PHOTO });
  });

  it('adds a Classic cocktail, sent as JSON, with no photo', async () => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, NEGRONI);

    expectStatus(response, 201);
    expect(response.body).toEqual({ id: expect.any(String), ...NEGRONI, photo: null });
  });

  it('adds a Classic cocktail sent without a slogan, a description or an accent colour, which it doesn\'t need', async () => {
    const { api } = await asAdmin();
    const { slogan: _slogan, description: _description, accentColour: _accentColour, ...classic } = NEGRONI;

    const response = await postCocktail(api, classic);

    expectStatus(response, 201);
    expect(response.body).toMatchObject({ slogan: null, description: null, accentColour: null });
  });

  it('answers a Signature cocktail without a photo with 409 SIGNATURE_WITHOUT_PHOTO, and keeps nothing', async () => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, TARATOR, null);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'SIGNATURE_WITHOUT_PHOTO', message: expect.stringContaining('photo') });
    expect(await adminCocktailList(api)).toEqual([]);
  });

  it('answers a Classic cocktail with a photo with 409 CLASSIC_WITH_PHOTO, and keeps nothing', async () => {
    const { api, authorization } = await asAdmin();

    const response = await withPhoto(api.post('/admin/cocktails').set('Authorization', authorization), NEGRONI);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'CLASSIC_WITH_PHOTO', message: expect.stringContaining('photo') });
    expect(await adminCocktailList(api)).toEqual([]);
  });

  it('answers a featured Classic cocktail with 409 CLASSIC_FEATURED, and keeps nothing', async () => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, { ...NEGRONI, featured: true });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'CLASSIC_FEATURED', message: expect.stringContaining('carousel') });
    expect(await adminCocktailList(api)).toEqual([]);
  });

  it.each(STARTING_BASE_SPIRITS.map((spirit) => spirit.id))('allows %s, one of the base spirits every backend starts with', async (baseSpirit) => {
    const { api } = await asAdmin();

    const added = await addCocktail(api, { ...NEGRONI, baseSpirit });

    expect(added.baseSpirit).toBe(baseSpirit);
  });

  it.each(ACCENT_COLOURS)('allows %s as an accent colour', async (accentColour) => {
    const { api } = await asAdmin();

    const added = await addCocktail(api, { ...TARATOR, accentColour });

    expect(added.accentColour).toBe(accentColour);
  });

  it('keeps a hidden Cocktail', async () => {
    const { api } = await asAdmin();

    const added = await addCocktail(api, { ...NEGRONI, hidden: true });

    expect(added).toMatchObject({ featured: false, hidden: true });
  });

  it('answers a slug another Cocktail has, of either kind, with 409 DUPLICATE_SLUG, and keeps nothing', async () => {
    const { api } = await asAdmin();
    const first = await addCocktail(api, TARATOR);

    const response = await postCocktail(api, classicAt(TARATOR.slug, 1));

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'DUPLICATE_SLUG', message: expect.any(String) });
    expect(await adminCocktailList(api)).toEqual([first]);
  });

  describe('refuses details it cannot keep with 400 VALIDATION_FAILED, naming each field', () => {
    it.each([
      ['a slug with capitals', { ...NEGRONI, slug: 'Negroni' }, ['slug']],
      ['a slug that ends in a hyphen', { ...NEGRONI, slug: 'negroni-' }, ['slug']],
      ['a blank name', { ...NEGRONI, name: '  ' }, ['name']],
      ['a name in two languages, which a Cocktail does not have', { ...NEGRONI, name: { bg: 'Негрони', en: 'Negroni' } }, ['name']],
      ['no kind', { ...NEGRONI, signature: undefined }, ['signature']],
      ['a kind as text', { ...NEGRONI, signature: 'classic' }, ['signature']],
      ['a blank Bulgarian slogan', { ...TARATOR, slogan: { ...TARATOR.slogan, bg: ' ' } }, ['slogan.bg']],
      ['a slogan in one language only', { ...TARATOR, slogan: TARATOR.slogan.en }, ['slogan']],
      ['a description with no English', { ...TARATOR, description: { bg: TARATOR.description.bg } }, ['description.en']],
      ['a Signature cocktail with no slogan, which its slide shows', { ...TARATOR, slogan: null }, ['slogan']],
      ['a Signature cocktail with no description, which its slide shows', { ...TARATOR, description: undefined }, ['description']],
      ['a Signature cocktail with no accent colour, which its card is lit in', { ...TARATOR, accentColour: null }, ['accentColour']],
      ['a Classic cocktail with a blank slogan, when it has one', { ...NEGRONI, slogan: { bg: ' ', en: 'Bitter.' } }, ['slogan.bg']],
      ['ingredients with no English', { ...NEGRONI, ingredients: { bg: NEGRONI.ingredients.bg } }, ['ingredients.en']],
      ['a base spirit that is not on the list', { ...NEGRONI, baseSpirit: 'beer' }, ['baseSpirit']],
      ['a base spirit in capitals', { ...NEGRONI, baseSpirit: 'Gin' }, ['baseSpirit']],
      ['a blank base spirit', { ...NEGRONI, baseSpirit: ' ' }, ['baseSpirit']],
      ['a volume of 0', { ...NEGRONI, volumeMl: 0 }, ['volumeMl']],
      ['a volume that is not a whole number of millilitres', { ...NEGRONI, volumeMl: 120.5 }, ['volumeMl']],
      ['a volume as text', { ...NEGRONI, volumeMl: '120 ml' }, ['volumeMl']],
      ['a negative price', { ...NEGRONI, price: -900 }, ['price']],
      ['a price in euro, not cents', { ...NEGRONI, price: 9.5 }, ['price']],
      ['no price, which a Cocktail always has', { ...NEGRONI, price: null }, ['price']],
      ['an accent colour that is not one of the drink colours', { ...TARATOR, accentColour: 'gold' }, ['accentColour']],
      ['an accent colour as a hex value', { ...TARATOR, accentColour: '#a9d13b' }, ['accentColour']],
      ['an accent colour as the CSS token', { ...TARATOR, accentColour: '--d-garden' }, ['accentColour']],
      ['featured as text', { ...NEGRONI, featured: 'yes' }, ['featured']],
      ['hidden left out', { ...NEGRONI, hidden: undefined }, ['hidden']],
      ['a position of 0', { ...NEGRONI, position: 0 }, ['position']],
      ['nothing at all', {}, ['slug', 'name', 'signature', 'ingredients', 'baseSpirit', 'volumeMl', 'price', 'featured', 'hidden', 'position']],
    ])('%s', async (_case, body, fields) => {
      const { api, authorization } = await asAdmin();

      const response = await api.post('/admin/cocktails').set('Authorization', authorization).send(body);

      expectValidationFailed(response, fields);
    });

    it('in a form upload too, by the same names, with the photo\'s own fields among them', async () => {
      const { api, authorization } = await asAdmin();

      const response = await withPhoto(api.post('/admin/cocktails').set('Authorization', authorization), { ...TARATOR, slogan: null, price: 9.5 }, {
        alt: { bg: TARATOR_ALT.bg },
      });

      expectValidationFailed(response, ['slogan', 'price', 'alt.en']);
    });

    it('and keeps nothing it refused', async () => {
      const { api } = await asAdmin();

      const response = await postCocktail(api, { ...TARATOR, baseSpirit: 'beer' });

      expectStatus(response, 400);
      expect(await adminCocktailList(api)).toEqual([]);
    });
  });

  // Details sent with a photo are held to the size a JSON body is held to: 100 kB (errors.test.ts).
  describe('details sent with a photo, as long as a JSON body may be', () => {
    /** Tarator's details as JSON text, padded with spaces (which JSON allows after a value) to `bytes` long in UTF-8. */
    const taratorText = (bytes: number) => {
      const json = JSON.stringify(TARATOR);
      return json + ' '.repeat(bytes - Buffer.byteLength(json));
    };

    it('are taken up to 100 kB', async () => {
      const { api, authorization } = await asAdmin();

      const response = await withPhoto(api.post('/admin/cocktails').set('Authorization', authorization), taratorText(100 * 1024));

      expectStatus(response, 201);
      expect(response.body).toMatchObject({ slug: TARATOR.slug, photo: SMALL_PHOTO });
    });

    it('over 100 kB, are answered 413 BODY_TOO_LARGE, naming them, and nothing is added', async () => {
      const { api, authorization } = await asAdmin();

      const response = await withPhoto(api.post('/admin/cocktails').set('Authorization', authorization), taratorText(100 * 1024 + 1));

      expectStatus(response, 413);
      expect(response.body).toEqual({ code: 'BODY_TOO_LARGE', message: expect.stringContaining('"details"') });
      expect(await adminCocktailList(api)).toEqual([]);
    });
  });
});

describe('GET /admin/cocktails', () => {
  it('lists no Cocktails before any are added', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.get('/admin/cocktails').set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual([]);
  });

  it('lists every Cocktail by position, hidden ones included', async () => {
    const { api } = await asAdmin();
    await addCocktail(api, cocktailAt('fridge', 13));
    await addCocktail(api, cocktailAt('machree', 2, { hidden: true }));
    await addCocktail(api, cocktailAt('tarator', 1));

    const list = await adminCocktailList(api);

    expect(list.map((cocktail) => [cocktail.slug, cocktail.hidden])).toEqual([
      ['tarator', false],
      ['machree', true],
      ['fridge', false],
    ]);
  });

  it('lists the Signature cocktails by their positions, then the Classic ones by theirs: each kind has its own order', async () => {
    const { api } = await asAdmin();
    await addCocktail(api, classicAt('martini', 2));
    await addCocktail(api, cocktailAt('machree', 2));
    await addCocktail(api, classicAt('negroni', 1));
    await addCocktail(api, cocktailAt('tarator', 1));

    const list = await adminCocktailList(api);

    expect(list.map((cocktail) => [cocktail.slug, cocktail.signature, cocktail.position])).toEqual([
      ['tarator', true, 1],
      ['machree', true, 2],
      ['negroni', false, 1],
      ['martini', false, 2],
    ]);
  });

  it('lists Cocktails that share a position in the same order on every load', async () => {
    const { api } = await asAdmin();
    for (const slug of ['spraoi', 'eden', 'soju']) await addCocktail(api, classicAt(slug, 7));

    const first = await adminCocktailList(api);
    const second = await adminCocktailList(api);

    expect(first.map((cocktail) => cocktail.slug).sort()).toEqual(['eden', 'soju', 'spraoi']);
    expect(second).toEqual(first);
  });

  it('gives each Cocktail its id, its kind and every detail', async () => {
    const { api } = await asAdmin();
    const tarator = await addCocktail(api, TARATOR);
    const negroni = await addCocktail(api, NEGRONI);

    expect(await adminCocktailList(api)).toEqual([
      { id: tarator.id, ...TARATOR, photo: SMALL_PHOTO },
      { id: negroni.id, ...NEGRONI, photo: null },
    ]);
  });
});

describe('PUT /admin/cocktails/:id', () => {
  it('replaces every detail and answers 200 with the Cocktail as it now is, its photo kept', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);
    const edited = {
      ...TARATOR,
      ingredients: { bg: 'водка, краставица, лимон', en: 'vodka, cucumber, lemon' },
      slogan: { bg: 'Супа за пиене.', en: 'Soup you drink.' },
      volumeMl: 300,
      price: 1100,
      accentColour: 'champagne',
      featured: true,
      hidden: true,
      position: 4,
    };

    const response = await api.put(`/admin/cocktails/${added.id}`).set('Authorization', authorization).send(edited);

    expectStatus(response, 200);
    expect(response.body).toEqual({ id: added.id, ...edited, photo: added.photo });
  });

  it('replaces the details and the photo in one form upload', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);
    const alt = { bg: 'Зелен коктейл', en: 'A green cocktail' };

    const response = await withPhoto(api.put(`/admin/cocktails/${added.id}`).set('Authorization', authorization), { ...TARATOR, price: 1200 }, { alt });

    expectStatus(response, 200);
    expect(response.body).toMatchObject({ price: 1200, photo: { ...SMALL_PHOTO, alt } });
    expect(response.body.photo.path).not.toBe(added.photo!.path);
  });

  it('makes a Classic cocktail Signature when its photo comes with it, in one form upload', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);
    const signature = { ...TARATOR, slug: NEGRONI.slug, name: NEGRONI.name, featured: true };

    const response = await withPhoto(api.put(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), signature);

    expectStatus(response, 200);
    expect(response.body).toEqual({ id: negroni.id, ...signature, photo: SMALL_PHOTO });
  });

  it('answers a Classic cocktail made Signature without a photo with 409 SIGNATURE_WITHOUT_PHOTO, and leaves it as it was', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api
      .put(`/admin/cocktails/${negroni.id}`)
      .set('Authorization', authorization)
      .send({ ...TARATOR, slug: NEGRONI.slug, name: NEGRONI.name });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'SIGNATURE_WITHOUT_PHOTO', message: expect.stringContaining('photo') });
    expect(await adminCocktailList(api)).toEqual([negroni]);
  });

  it('makes a Signature cocktail Classic: it lets its photo go, and the carousel with it', async () => {
    const { api, authorization } = await asAdmin();
    const tarator = await addFeaturedCocktail(api, TARATOR);
    const classic = { ...NEGRONI, slug: TARATOR.slug, name: TARATOR.name };

    const response = await api.put(`/admin/cocktails/${tarator.id}`).set('Authorization', authorization).send(classic);

    expectStatus(response, 200);
    expect(response.body).toEqual({ id: tarator.id, ...classic, photo: null });
  });

  it('answers featuring a Classic cocktail with 409 CLASSIC_FEATURED, and leaves it as it was', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api
      .put(`/admin/cocktails/${negroni.id}`)
      .set('Authorization', authorization)
      .send({ ...asSent(negroni), featured: true, price: 1200 });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'CLASSIC_FEATURED', message: expect.stringContaining('carousel') });
    expect(await adminCocktailList(api)).toEqual([negroni]);
  });

  it('answers a photo sent with a Classic cocktail with 409 CLASSIC_WITH_PHOTO, and leaves it as it was', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await withPhoto(api.put(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), { ...asSent(negroni), price: 1200 });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'CLASSIC_WITH_PHOTO', message: expect.stringContaining('photo') });
    expect(await adminCocktailList(api)).toEqual([negroni]);
  });

  it('keeps the change: the list shows the Cocktail as edited, once', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, NEGRONI);

    const response = await api.put(`/admin/cocktails/${added.id}`).set('Authorization', authorization).send({ ...asSent(added), price: 1200 });

    expectStatus(response, 200);
    expect(await adminCocktailList(api)).toEqual([{ ...added, price: 1200 }]);
  });

  it('lets a Cocktail keep its own slug', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await api.put(`/admin/cocktails/${added.id}`).set('Authorization', authorization).send(asSent(added));

    expectStatus(response, 200);
    expect(response.body).toEqual(added);
  });

  it("answers another Cocktail's slug with 409 DUPLICATE_SLUG, and leaves the Cocktail as it was", async () => {
    const { api, authorization } = await asAdmin();
    const tarator = await addCocktail(api, TARATOR);
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api
      .put(`/admin/cocktails/${negroni.id}`)
      .set('Authorization', authorization)
      .send({ ...asSent(negroni), slug: tarator.slug });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'DUPLICATE_SLUG', message: expect.any(String) });
    expect(await adminCocktailList(api)).toEqual([tarator, negroni]);
  });

  it('answers an id no Cocktail has with 404 COCKTAIL_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/cocktails/no-such-cocktail').set('Authorization', authorization).send(NEGRONI);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'COCKTAIL_NOT_FOUND', message: expect.any(String) });
  });

  it('refuses details it cannot keep with 400 VALIDATION_FAILED, and leaves the Cocktail as it was', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await api
      .put(`/admin/cocktails/${added.id}`)
      .set('Authorization', authorization)
      .send({ ...asSent(added), accentColour: 'gold' });

    expectValidationFailed(response, ['accentColour']);
    expect(await adminCocktailList(api)).toEqual([added]);
  });
});

describe('DELETE /admin/cocktails/:id', () => {
  it('deletes the Cocktail and answers 204 with no body', async () => {
    const { api, authorization } = await asAdmin();
    const tarator = await addCocktail(api, TARATOR);
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api.delete(`/admin/cocktails/${tarator.id}`).set('Authorization', authorization);

    expectStatus(response, 204);
    expect(response.text).toBe('');
    expect(await adminCocktailList(api)).toEqual([negroni]);
  });

  it('answers an id no Cocktail has with 404 COCKTAIL_NOT_FOUND, also when it was just deleted', async () => {
    const { api, authorization } = await asAdmin();
    const { id } = await addCocktail(api, NEGRONI);
    expectStatus(await api.delete(`/admin/cocktails/${id}`).set('Authorization', authorization), 204);

    const response = await api.delete(`/admin/cocktails/${id}`).set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'COCKTAIL_NOT_FOUND', message: expect.any(String) });
  });
});

describe('without a token', () => {
  it.each([
    ['GET', '/admin/cocktails'],
    ['POST', '/admin/cocktails'],
    ['PUT', '/admin/cocktails/some-id'],
    ['DELETE', '/admin/cocktails/some-id'],
    ['PUT', '/admin/cocktails/some-id/photo'],
    ['PUT', '/admin/cocktails/some-id/photo/alt'],
    ['DELETE', '/admin/cocktails/some-id/photo'],
  ] as const)('%s %s answers 401 LOGIN_REQUIRED and changes nothing', async (method, path) => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await api[method.toLowerCase() as Lowercase<typeof method>](path.replace('some-id', added.id)).send(classicAt('martini', 2));

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
    expect(await adminCocktailList(api)).toEqual([added]);
  });
});
