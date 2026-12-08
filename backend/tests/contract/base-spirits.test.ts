// Seam: the HTTP API of the fully composed backend. The Base spirits a Cocktail is built on are a list the Admin keeps
// (#58): guests read it at /public/base-spirits (the menu's filter chips), and the admin panel lists, adds, renames,
// reorders and deletes them under /admin/base-spirits, with the token from a login. A base spirit has a name in both
// languages and a Position, the chips' order. Every backend starts with the seven the menu always had. A Cocktail's
// base is one on the list, and a base a Cocktail is on can't be deleted.
import { describe, expect, it } from 'vitest';
import { addBaseSpirit, editBaseSpirit, MEZCAL, publicBaseSpiritNames, STARTING_BASE_SPIRITS } from '../support/base-spirits.ts';
import { addCocktail, adminCocktailList, asSent, editCocktail, NEGRONI, postCocktail, TARATOR } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { asAdmin, createTestBackend } from '../support/test-backend.ts';

describe('GET /public/base-spirits', () => {
  it('answers the seven the bar starts with, in the chips\' order, each with its id and its name in both languages', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/base-spirits');

    expectStatus(response, 200);
    expect(response.body).toEqual(STARTING_BASE_SPIRITS);
  });

  it('is asked for again before every use, so an Admin\'s change shows on the next load', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/base-spirits');

    expect(response.headers['cache-control']).toBe('no-cache');
  });
});

describe('GET /admin/base-spirits', () => {
  it('lists the same, each with its position', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.get('/admin/base-spirits').set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual(STARTING_BASE_SPIRITS.map((spirit, index) => ({ ...spirit, position: index + 1 })));
  });

  it('answers 401 LOGIN_REQUIRED without a token', async () => {
    const api = await createTestBackend();

    const response = await api.get('/admin/base-spirits');

    expectStatus(response, 401);
    expect(response.body.code).toBe('LOGIN_REQUIRED');
  });
});

describe('POST /admin/base-spirits', () => {
  it('adds a base spirit and answers 201 with it: its new id, its name and its position', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.post('/admin/base-spirits').set('Authorization', authorization).send(MEZCAL);

    expectStatus(response, 201);
    expect(response.body).toEqual({ id: expect.any(String), ...MEZCAL });
  });

  it('puts it on the guests\' list at its position, after the seven', async () => {
    const { api } = await asAdmin();

    const added = await addBaseSpirit({ api, spirit: MEZCAL });

    expect((await api.get('/public/base-spirits')).body.at(-1)).toEqual({ id: added.id, name: MEZCAL.name });
  });

  it('gives each one an id of its own, never one of the seven\'s', async () => {
    const { api } = await asAdmin();

    const ids = [(await addBaseSpirit({ api })).id, (await addBaseSpirit({ api })).id];

    expect(new Set(ids).size).toBe(2);
    expect(ids.filter((id) => STARTING_BASE_SPIRITS.some((spirit) => spirit.id === id))).toEqual([]);
  });

  describe('refuses details it cannot keep with 400 VALIDATION_FAILED, naming each field, and keeps nothing', () => {
    it.each([
      ['a name with no English', { ...MEZCAL, name: { bg: 'Мескал' } }, ['name.en']],
      ['a blank Bulgarian name', { ...MEZCAL, name: { bg: '  ', en: 'Mezcal' } }, ['name.bg']],
      ['a name in one language only', { ...MEZCAL, name: 'Mezcal' }, ['name']],
      ['a position of 0', { ...MEZCAL, position: 0 }, ['position']],
      ['a position that is not a whole number', { ...MEZCAL, position: 1.5 }, ['position']],
      ['nothing at all', {}, ['name', 'position']],
    ])('%s', async (_case, body, fields) => {
      const { api, authorization } = await asAdmin();

      const response = await api.post('/admin/base-spirits').set('Authorization', authorization).send(body);

      expectValidationFailed(response, fields);
      expect(await publicBaseSpiritNames(api)).toHaveLength(STARTING_BASE_SPIRITS.length);
    });
  });
});

describe('PUT /admin/base-spirits/:id', () => {
  it('renames a base spirit, keeping its id, and guests get the new name', async () => {
    const { api } = await asAdmin();

    const renamed = await editBaseSpirit({ api, id: 'whiskey', spirit: { name: { bg: 'Уиски и бърбън', en: 'Whisky & bourbon' }, position: 2 } });

    expect(renamed).toEqual({ id: 'whiskey', name: { bg: 'Уиски и бърбън', en: 'Whisky & bourbon' }, position: 2 });
    expect((await publicBaseSpiritNames(api))[1]).toBe('Whisky & bourbon');
  });

  it('moves a base spirit, by its position, as the admin panel moves one: each whose place changes saved at its new one', async () => {
    const { api } = await asAdmin();

    // Soju up one place, past Cognac: the two swap positions
    await editBaseSpirit({ api, id: 'soju', spirit: { name: { bg: 'Соджу', en: 'Soju' }, position: 6 } });
    await editBaseSpirit({ api, id: 'cognac', spirit: { name: { bg: 'Коняк', en: 'Cognac' }, position: 7 } });

    expect(await publicBaseSpiritNames(api)).toEqual(['Vodka', 'Whiskey', 'Rum', 'Tequila', 'Gin', 'Soju', 'Cognac']);
  });

  it('lists those that share a position in the order of their ids, the same on every load', async () => {
    const { api } = await asAdmin();

    await editBaseSpirit({ api, id: 'vodka', spirit: { name: { bg: 'Водка', en: 'Vodka' }, position: 5 } });

    // Gin and Vodka both 5: 'gin' before 'vodka'
    expect(await publicBaseSpiritNames(api)).toEqual(['Whiskey', 'Rum', 'Tequila', 'Gin', 'Vodka', 'Cognac', 'Soju']);
  });

  it('answers an id no base spirit has with 404 BASE_SPIRIT_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/base-spirits/beer').set('Authorization', authorization).send(MEZCAL);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'BASE_SPIRIT_NOT_FOUND', message: expect.any(String) });
  });

  it('refuses a body it cannot keep with 400 VALIDATION_FAILED, and changes nothing', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/base-spirits/vodka').set('Authorization', authorization).send({ name: { bg: 'Водка', en: ' ' }, position: 1 });

    expectValidationFailed(response, ['name.en']);
    expect((await publicBaseSpiritNames(api))[0]).toBe('Vodka');
  });
});

describe('DELETE /admin/base-spirits/:id', () => {
  it('deletes a base spirit no Cocktail is on, answers 204, and guests no longer get it', async () => {
    const { api, authorization } = await asAdmin();
    await addCocktail(api, { ...NEGRONI, baseSpirit: 'gin' });

    const response = await api.delete('/admin/base-spirits/soju').set('Authorization', authorization);

    expectStatus(response, 204);
    expect(await publicBaseSpiritNames(api)).toEqual(['Vodka', 'Whiskey', 'Rum', 'Tequila', 'Gin', 'Cognac']);
  });

  it.each([
    ['a Cocktail guests see', { hidden: false }],
    ['a hidden Cocktail', { hidden: true }],
  ])('refuses to delete a base spirit %s is on with 409 BASE_SPIRIT_IN_USE, and keeps it', async (_case, changes) => {
    const { api, authorization } = await asAdmin();
    await addCocktail(api, { ...NEGRONI, baseSpirit: 'gin', ...changes });

    const response = await api.delete('/admin/base-spirits/gin').set('Authorization', authorization);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'BASE_SPIRIT_IN_USE', message: expect.any(String) });
    expect(await publicBaseSpiritNames(api)).toContain('Gin');
  });

  it('deletes one once no Cocktail is on it any more', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, { ...NEGRONI, baseSpirit: 'gin' });
    await editCocktail(api, negroni.id, { ...asSent(negroni), baseSpirit: 'rum' });

    const response = await api.delete('/admin/base-spirits/gin').set('Authorization', authorization);

    expectStatus(response, 204);
  });

  it('answers an id no base spirit has with 404 BASE_SPIRIT_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.delete('/admin/base-spirits/beer').set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'BASE_SPIRIT_NOT_FOUND', message: expect.any(String) });
  });
});

describe('a Cocktail\'s base spirit, one on the list', () => {
  it('may be a base spirit an Admin added, and guests see the Cocktail on it', async () => {
    const { api } = await asAdmin();
    const mezcal = await addBaseSpirit({ api, spirit: MEZCAL });

    const added = await addCocktail(api, { ...NEGRONI, slug: 'mezcal-negroni', baseSpirit: mezcal.id });

    expect(added.baseSpirit).toBe(mezcal.id);
    expect((await api.get('/public/cocktails')).body).toMatchObject([{ slug: 'mezcal-negroni', baseSpirit: mezcal.id }]);
  });

  it.each([
    ['a Signature cocktail, with its photo', TARATOR],
    ['a Classic cocktail', NEGRONI],
  ])('is refused, when added as %s on one the list does not have, with 400 VALIDATION_FAILED on baseSpirit, and nothing is kept', async (_case, cocktail) => {
    const { api } = await asAdmin();

    const response = await postCocktail(api, { ...cocktail, baseSpirit: 'beer' });

    expectValidationFailed(response, ['baseSpirit']);
    expect(await adminCocktailList(api)).toEqual([]);
  });

  it('is refused when a Cocktail is changed to one the list does not have, and the Cocktail stays as it was', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api.put(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization).send({ ...asSent(negroni), baseSpirit: 'beer' });

    expectValidationFailed(response, ['baseSpirit']);
    expect(await adminCocktailList(api)).toEqual([negroni]);
  });

  it('is refused once deleted: a Cocktail can\'t be put on it any more', async () => {
    const { api, authorization } = await asAdmin();
    const mezcal = await addBaseSpirit({ api, spirit: MEZCAL });
    expectStatus(await api.delete(`/admin/base-spirits/${mezcal.id}`).set('Authorization', authorization), 204);

    const response = await postCocktail(api, { ...NEGRONI, baseSpirit: mezcal.id });

    expectValidationFailed(response, ['baseSpirit']);
  });

  it('follows a rename at once: the Cocktail names its base by id, so the menu shows the new name', async () => {
    const { api } = await asAdmin();
    await addCocktail(api, { ...NEGRONI, baseSpirit: 'gin' });

    await editBaseSpirit({ api, id: 'gin', spirit: { name: { bg: 'Джин и женевер', en: 'Gin & genever' }, position: 5 } });

    expect((await api.get('/public/cocktails')).body).toMatchObject([{ baseSpirit: 'gin' }]);
    expect((await api.get('/public/base-spirits')).body).toContainEqual({ id: 'gin', name: { bg: 'Джин и женевер', en: 'Gin & genever' } });
  });
});
