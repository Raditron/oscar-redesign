// Seam: the HTTP API of the fully composed backend. The menu's Sections are a list the Admin keeps (#60): the admin
// panel lists, adds, renames, describes, changes the look of, reorders and deletes them under /admin/sections, with the
// token from a login. A Section has a slug (its anchor on the menu page), a name in both languages, an optional
// description, a Look (list or accordion) and a Position. Every backend starts with the three the menu always had. A
// Category is in a Section on the list, and a Section that holds one can't be deleted. Guests read the Sections inside
// GET /public/categories (public-categories.test.ts).
import { describe, expect, it } from 'vitest';
import { addCategory, adminCategoryList, asSent as categoryAsSent, categoryAt, newItem, SCOTCH } from '../support/categories.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { addSection, adminSectionList, asSent, editSection, NUTS, publicSectionIds, STARTING_SECTIONS } from '../support/sections.ts';
import { asAdmin, createTestBackend } from '../support/test-backend.ts';

describe('GET /admin/sections', () => {
  it('lists the three the bar starts with, in order, each with its id, slug, name, description, look and position', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.get('/admin/sections').set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual(STARTING_SECTIONS);
  });

  it('answers 401 LOGIN_REQUIRED without a token', async () => {
    const api = await createTestBackend();

    const response = await api.get('/admin/sections');

    expectStatus(response, 401);
    expect(response.body.code).toBe('LOGIN_REQUIRED');
  });
});

describe('POST /admin/sections', () => {
  it('adds a Section and answers 201 with it: its new id and all it was sent', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.post('/admin/sections').set('Authorization', authorization).send(NUTS);

    expectStatus(response, 201);
    expect(response.body).toEqual({ id: expect.any(String), ...NUTS });
  });

  it('lists it at its position, after the three', async () => {
    const { api } = await asAdmin();

    const added = await addSection({ api, section: NUTS });

    expect(await adminSectionList(api)).toEqual([...STARTING_SECTIONS, added]);
  });

  it('gives each one a new UUID, never one of the three’s', async () => {
    const { api } = await asAdmin();

    const ids = [(await addSection({ api, section: NUTS })).id, (await addSection({ api, section: { ...NUTS, slug: 'soft' } })).id];

    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('keeps one with no description (null), and one that looks like an accordion', async () => {
    const { api } = await asAdmin();

    const added = await addSection({ api, section: { ...NUTS, description: null, look: 'accordion' } });

    expect(added).toMatchObject({ description: null, look: 'accordion' });
  });

  it('may have the slug a Category has: there is no rule between the two', async () => {
    const { api } = await asAdmin();
    await addCategory(api, categoryAt('spirits', 'nuts', 1));

    const added = await addSection({ api, section: NUTS });

    expect(added.slug).toBe('nuts');
  });

  it('answers a slug another Section has with 409 DUPLICATE_SLUG, and keeps nothing', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.post('/admin/sections').set('Authorization', authorization).send({ ...NUTS, slug: 'spirits' });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'DUPLICATE_SLUG', message: expect.any(String) });
    expect(await adminSectionList(api)).toEqual(STARTING_SECTIONS);
  });

  describe('refuses details it cannot keep with 400 VALIDATION_FAILED, naming each field, and keeps nothing', () => {
    it.each([
      ['a slug with capitals', { ...NUTS, slug: 'Nuts' }, ['slug']],
      ['a slug in Cyrillic', { ...NUTS, slug: 'ядки' }, ['slug']],
      ['the id of the cocktails on the menu page', { ...NUTS, slug: 'cocktails' }, ['slug']],
      ['the id of the menu page’s Sections box', { ...NUTS, slug: 'menu-sections' }, ['slug']],
      ['a slug the menu page makes up for a Section’s heading', { ...NUTS, slug: 'menu-section-1-h' }, ['slug']],
      ['a slug the menu page makes up for a Special night’s part', { ...NUTS, slug: 'special-night-part-2' }, ['slug']],
      ['a slug the menu page makes up under a night', { ...NUTS, slug: 'regular-nuts' }, ['slug']],
      ['a name with no English', { ...NUTS, name: { bg: 'Ядки' } }, ['name.en']],
      ['a blank Bulgarian name', { ...NUTS, name: { bg: ' ', en: 'Nuts' } }, ['name.bg']],
      ['a description in one language only', { ...NUTS, description: { bg: 'Към питието.' } }, ['description.en']],
      ['a blank English description, rather than null for none', { ...NUTS, description: { bg: 'Към питието.', en: '  ' } }, ['description.en']],
      ['a description of 301 characters in Bulgarian', { ...NUTS, description: { bg: 'я'.repeat(301), en: 'Nuts.' } }, ['description']],
      ['a description of 301 characters in English', { ...NUTS, description: { bg: 'Ядки.', en: 'n'.repeat(301) } }, ['description']],
      ['no description at all, rather than null', { ...NUTS, description: undefined }, ['description']],
      ['a look there is none of', { ...NUTS, look: 'cards' }, ['look']],
      ['the look in Bulgarian', { ...NUTS, look: 'списък' }, ['look']],
      ['a position of 0', { ...NUTS, position: 0 }, ['position']],
      ['a position that is not a whole number', { ...NUTS, position: 1.5 }, ['position']],
      ['nothing at all', {}, ['slug', 'name', 'description', 'look', 'position']],
    ])('%s', async (_case, body, fields) => {
      const { api, authorization } = await asAdmin();

      const response = await api.post('/admin/sections').set('Authorization', authorization).send(body);

      expectValidationFailed(response, fields);
      expect(await adminSectionList(api)).toEqual(STARTING_SECTIONS);
    });
  });

  it('keeps a description of exactly 300 characters in each language', async () => {
    const { api } = await asAdmin();
    const description = { bg: 'я'.repeat(300), en: 'n'.repeat(300) };

    const added = await addSection({ api, section: { ...NUTS, description } });

    expect(added.description).toEqual(description);
  });
});

describe('PUT /admin/sections/:id', () => {
  it('renames, describes, changes the look of and moves a Section, keeping its id, and answers it as it now is', async () => {
    const { api } = await asAdmin();
    const changed = {
      slug: 'drinks',
      name: { bg: 'Напитки', en: 'Drinks' },
      description: { bg: 'Всичко в бутилка.', en: 'All things bottled.' },
      look: 'list',
      position: 1,
    } as const;

    const edited = await editSection({ api, id: 'spirits', section: changed });

    expect(edited).toEqual({ id: 'spirits', ...changed });
    expect(await adminSectionList(api)).toContainEqual(edited);
  });

  it('moves one as the admin panel moves one: each whose place changes saved at its new one', async () => {
    const { api } = await asAdmin();
    const [shots, sets] = STARTING_SECTIONS;

    // Sets up one place, past Shots: the two swap positions
    await editSection({ api, id: 'sets', section: { ...asSent(sets!), position: 1 } });
    await editSection({ api, id: 'shots', section: { ...asSent(shots!), position: 2 } });

    expect(await publicSectionIds(api)).toEqual(['sets', 'shots', 'spirits']);
  });

  it('keeps its own slug when it is saved again', async () => {
    const { api } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });

    const edited = await editSection({ api, id: nuts.id, section: { ...asSent(nuts), name: { bg: 'Ядки и бадеми', en: 'Nuts and almonds' } } });

    expect(edited).toEqual({ ...nuts, name: { bg: 'Ядки и бадеми', en: 'Nuts and almonds' } });
  });

  it('answers another Section’s slug with 409 DUPLICATE_SLUG, and leaves the Section as it was', async () => {
    const { api, authorization } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });

    const response = await api.put(`/admin/sections/${nuts.id}`).set('Authorization', authorization).send({ ...asSent(nuts), slug: 'shots' });

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'DUPLICATE_SLUG', message: expect.any(String) });
    expect(await adminSectionList(api)).toEqual([...STARTING_SECTIONS, nuts]);
  });

  it('refuses a slug the menu page uses with 400 VALIDATION_FAILED on slug, and leaves the Section as it was', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/sections/shots').set('Authorization', authorization).send({ ...asSent(STARTING_SECTIONS[0]!), slug: 'classics' });

    expectValidationFailed(response, ['slug']);
    expect(await adminSectionList(api)).toEqual(STARTING_SECTIONS);
  });

  it('answers an id no Section has with 404 SECTION_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/sections/nuts').set('Authorization', authorization).send(NUTS);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'SECTION_NOT_FOUND', message: expect.any(String) });
  });
});

describe('DELETE /admin/sections/:id', () => {
  it.each([
    ['one an Admin added', async (api: Awaited<ReturnType<typeof asAdmin>>['api']) => (await addSection({ api, section: NUTS })).id],
    ['one the bar started with', async () => 'sets'],
  ])('deletes %s that holds no Category, answers 204, and it is gone', async (_case, idOf) => {
    const { api, authorization } = await asAdmin();
    await addCategory(api, categoryAt('shots', 'shots', 1));
    const id = await idOf(api);

    const response = await api.delete(`/admin/sections/${id}`).set('Authorization', authorization);

    expectStatus(response, 204);
    expect(response.text).toBe('');
    expect((await adminSectionList(api)).map((section) => section.id)).not.toContain(id);
  });

  it.each([
    ['a Category guests see', newItem('Jura 10')],
    ['a Category with every item hidden', { ...newItem('Jura 10'), hidden: true }],
  ])('refuses to delete a Section that holds %s with 409 SECTION_IN_USE, naming it, and keeps both', async (_case, item) => {
    const { api, authorization } = await asAdmin();
    const scotch = await addCategory(api, { ...SCOTCH, items: [item] });

    const response = await api.delete('/admin/sections/spirits').set('Authorization', authorization);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'SECTION_IN_USE', message: expect.stringContaining('Scotch whisky') });
    expect(await adminSectionList(api)).toEqual(STARTING_SECTIONS);
    expect(await adminCategoryList(api)).toEqual([scotch]);
  });

  it('deletes one once its Categories are moved to another', async () => {
    const { api, authorization } = await asAdmin();
    const scotch = await addCategory(api, SCOTCH);
    const nuts = await addSection({ api, section: NUTS });
    expectStatus(await api.put(`/admin/categories/${scotch.id}`).set('Authorization', authorization).send({ ...categoryAsSent(scotch), section: nuts.id }), 200);

    const response = await api.delete('/admin/sections/spirits').set('Authorization', authorization);

    expectStatus(response, 204);
  });

  it('answers an id no Section has with 404 SECTION_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.delete('/admin/sections/nuts').set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'SECTION_NOT_FOUND', message: expect.any(String) });
  });
});

describe('without a token', () => {
  it.each([
    ['GET', '/admin/sections'],
    ['POST', '/admin/sections'],
    ['PUT', '/admin/sections/shots'],
    ['DELETE', '/admin/sections/sets'],
  ] as const)('%s %s answers 401 LOGIN_REQUIRED and changes nothing', async (method, path) => {
    const api = await createTestBackend();

    const response = await api[method.toLowerCase() as Lowercase<typeof method>](path).send(NUTS);

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
    expect(await publicSectionIds(api)).toEqual(['shots', 'sets', 'spirits']);
  });
});

describe('a Category’s Section, one on the list', () => {
  it('may be one an Admin added: guests get the Category in it, after Спиртни напитки', async () => {
    const { api } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });

    await addCategory(api, { ...categoryAt(nuts.id, 'cashews', 1), name: { bg: 'Кашу', en: 'Cashews' } });

    const { sections } = (await api.get('/public/categories')).body;
    expect(sections.map((section: { slug: string }) => section.slug)).toEqual(['shots', 'sets', 'spirits', 'nuts']);
    expect(sections[3]).toMatchObject({ id: nuts.id, name: NUTS.name, categories: [{ slug: 'cashews', name: { bg: 'Кашу', en: 'Cashews' } }] });
  });

  it('is refused, when a Category is added in one the list does not have, with 400 VALIDATION_FAILED on section, and nothing is kept', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.post('/admin/categories').set('Authorization', authorization).send(categoryAt('nuts', 'cashews', 1));

    expectValidationFailed(response, ['section']);
    expect(await adminCategoryList(api)).toEqual([]);
  });

  it('is refused when a Category is moved to one the list does not have, and the Category stays as it was', async () => {
    const { api, authorization } = await asAdmin();
    const scotch = await addCategory(api, SCOTCH);

    const response = await api.put(`/admin/categories/${scotch.id}`).set('Authorization', authorization).send({ ...categoryAsSent(scotch), section: 'nuts' });

    expectValidationFailed(response, ['section']);
    expect(await adminCategoryList(api)).toEqual([scotch]);
  });

  it('is refused once deleted: a Category can’t be put in it any more', async () => {
    const { api, authorization } = await asAdmin();
    expectStatus(await api.delete('/admin/sections/sets').set('Authorization', authorization), 204);

    const response = await api.post('/admin/categories').set('Authorization', authorization).send(categoryAt('sets', 'sets', 1));

    expectValidationFailed(response, ['section']);
  });

  it('follows a rename at once: the Category names its Section by id', async () => {
    const { api } = await asAdmin();
    await addCategory(api, SCOTCH);

    await editSection({ api, id: 'spirits', section: { ...asSent(STARTING_SECTIONS[2]!), name: { bg: 'Спиртно', en: 'Spirits & wine' } } });

    const { sections } = (await api.get('/public/categories')).body;
    expect(sections[2]).toMatchObject({ id: 'spirits', name: { bg: 'Спиртно', en: 'Spirits & wine' }, categories: [{ slug: 'whisky' }] });
    expect((await adminCategoryList(api))[0]?.section).toBe('spirits');
  });
});
