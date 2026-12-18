// Seam: the HTTP API of the fully composed backend. Guests get the menu's Categories from GET /public/categories,
// without a token: `sections`, every Section the Admin keeps (#60) in their order, each with what the page draws it by
// and its Categories by position, each with its visible MenuItems in the bar's order. Hidden items never appear; an
// unconfirmed price is null, and the site shows "—" for it. For the site from before #60, which stays live until the
// new one is uploaded, the answer keeps its old keys too: `shots`, `sets` and `spirits`, the Categories of the
// Section with that id, as before. The Categories and Sections are added the way the admin panel adds them.
import { describe, expect, it } from 'vitest';
import { addCategory, asSent, categoryAt, newItem, SCOTCH } from '../support/categories.ts';
import { expectStatus } from '../support/expect-status.ts';
import { addSection, asSent as sectionAsSent, editSection, NUTS, STARTING_SECTIONS, type AdminSection } from '../support/sections.ts';
import { asAdmin, createTestBackend, logInAsAdmin } from '../support/test-backend.ts';

/** A Section as guests get it, with the Categories given: what the admin panel lists, but for its position. */
const publicSection = ({ position: _position, ...section }: AdminSection, categories: readonly object[] = []) => ({ ...section, categories });

describe('GET /public/categories', () => {
  it('gives every Section, empty, before any Categories are added: the three the bar starts with, and the old keys', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body).toEqual({ shots: [], sets: [], spirits: [], sections: STARTING_SECTIONS.map((section) => publicSection(section)) });
  });

  it('lets a browser keep the menu only if it checks back on every load, like every public answer', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('gives each Category its slug, name, serving size and items, each item with its name, note and price', async () => {
    const api = await createTestBackend();
    const coke = newItem('Coca-Cola · 330 ml', 300);
    const redBull = { ...newItem('Red Bull · 250 ml', 400), note: { bg: 'енергийна напитка', en: 'energy drink' } };
    const added = await addCategory(api, { ...categoryAt('spirits', 'soft', 10), name: { bg: 'Безалкохолни', en: 'Soft drinks' }, items: [coke, redBull] });

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body.spirits).toEqual([
      {
        id: added.id,
        slug: 'soft',
        name: { bg: 'Безалкохолни', en: 'Soft drinks' },
        servingSize: null,
        items: [
          { id: added.items[0]!.id, name: coke.name, note: null, price: 300 },
          { id: added.items[1]!.id, name: redBull.name, note: { bg: 'енергийна напитка', en: 'energy drink' }, price: 400 },
        ],
      },
    ]);
  });

  it('gives each Category and each item the id the admin panel knows it by: the happy hour keys its discounts by them (#65)', async () => {
    const api = await createTestBackend();
    const added = await addCategory(api, SCOTCH);

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body.spirits[0].id).toBe(added.id);
    expect(response.body.spirits[0].items.map((item: { id: string }) => item.id)).toEqual(added.items.map((item) => item.id));
  });

  it('gives a serving size as each language writes it, and null where there is none', async () => {
    const api = await createTestBackend();
    await addCategory(api, { ...categoryAt('spirits', 'beer', 9), servingSize: { bg: '0,5 l', en: '0.5 l' } });
    await addCategory(api, categoryAt('spirits', 'soft', 10));

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body.spirits.map((category: { servingSize: unknown }) => category.servingSize)).toEqual([
      { bg: '0,5 l', en: '0.5 l' },
      null,
    ]);
  });

  it("puts each Category in its Section, and each Section's Categories by position", async () => {
    const api = await createTestBackend();
    for (const category of [
      categoryAt('spirits', 'gin', 2),
      categoryAt('sets', 'sets', 1),
      categoryAt('spirits', 'vodka', 1),
      categoryAt('shots', 'shots', 1),
    ]) {
      await addCategory(api, category);
    }

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    const slugsIn = (section: string) => response.body[section].map((category: { slug: string }) => category.slug);
    expect([slugsIn('shots'), slugsIn('sets'), slugsIn('spirits')]).toEqual([['shots'], ['sets'], ['vodka', 'gin']]);
  });

  it('leaves hidden items out, and keeps the others in the order the bar chose', async () => {
    const api = await createTestBackend();
    const [loch, jura, ancnoc] = SCOTCH.items;
    await addCategory(api, { ...SCOTCH, items: [ancnoc, { ...jura!, hidden: true }, loch] });

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body.spirits[0].items.map((item: { name: { en: string } }) => item.name.en)).toEqual(['anCnoc', 'Loch Lomond']);
  });

  it('gives an unconfirmed price as null, and a price of 0 € as 0', async () => {
    const api = await createTestBackend();
    await addCategory(api, { ...SCOTCH, items: [newItem('Averna', null), newItem('Water', 0)] });

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    expect(response.body.spirits[0].items.map((item: { price: number | null }) => item.price)).toEqual([null, 0]);
  });

  it("shows an Admin's edit on the next load: an item hidden is gone", async () => {
    const api = await createTestBackend();
    const added = await addCategory(api, SCOTCH);
    const edit = await api
      .put(`/admin/categories/${added.id}`)
      .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
      .send({ ...asSent(added), items: added.items.map((item) => ({ ...item, hidden: item.name.en !== 'Jura 10' })) });
    expectStatus(edit, 200);

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    const jura = added.items.find((item) => item.name.en === 'Jura 10')!;
    expect(response.body.spirits[0].items).toEqual([{ id: jura.id, name: { bg: 'Jura 10', en: 'Jura 10' }, note: null, price: 900 }]);
  });
});

describe('GET /public/categories: its Sections (#60)', () => {
  it('gives every Section in the Admin’s order, each with its id, slug, look, name, description and Categories, a Section with none too', async () => {
    const { api } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });
    const cashews = { ...categoryAt(nuts.id, 'cashews', 1), name: { bg: 'Кашу', en: 'Cashews' } };
    const addedCashews = await addCategory(api, cashews);
    await addCategory(api, SCOTCH);

    const response = await api.get('/public/categories');

    expectStatus(response, 200);
    const [shots, sets, spirits] = STARTING_SECTIONS;
    expect(response.body.sections).toEqual([
      publicSection(shots!),
      publicSection(sets!),
      publicSection(spirits!, [expect.objectContaining({ slug: 'whisky' })]),
      publicSection(nuts, [
        {
          id: addedCashews.id,
          slug: 'cashews',
          name: { bg: 'Кашу', en: 'Cashews' },
          servingSize: null,
          items: [{ id: addedCashews.items[0]!.id, name: { bg: 'cashews', en: 'cashews' }, note: null, price: 500 }],
        },
      ]),
    ]);
  });

  it('writes each Section’s Categories as the old keys write them, its hidden items left out', async () => {
    const api = await createTestBackend();
    const [loch, jura, ancnoc] = SCOTCH.items;
    await addCategory(api, { ...SCOTCH, items: [loch, { ...jura!, hidden: true }, ancnoc] });
    await addCategory(api, categoryAt('spirits', 'gin', 9));

    const { body } = await api.get('/public/categories');

    expect(body.sections[2].categories).toEqual(body.spirits);
    expect(body.spirits.map((category: { slug: string }) => category.slug)).toEqual(['whisky', 'gin']);
  });

  it('shows a rename, a new description, another look and a move at the next read', async () => {
    const { api } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });
    const changed = {
      slug: 'snacks',
      name: { bg: 'Мезета', en: 'Snacks' },
      description: { bg: 'Солено към бирата.', en: 'Something salty with your beer.' },
      look: 'accordion',
    } as const;

    await editSection({ api, id: nuts.id, section: { ...changed, position: 1 } });
    await editSection({ api, id: 'shots', section: { ...sectionAsSent(STARTING_SECTIONS[0]!), position: 2 } });
    await editSection({ api, id: 'sets', section: { ...sectionAsSent(STARTING_SECTIONS[1]!), position: 3 } });
    await editSection({ api, id: 'spirits', section: { ...sectionAsSent(STARTING_SECTIONS[2]!), position: 4 } });

    const { sections } = (await api.get('/public/categories')).body;
    expect(sections.map((section: { id: string }) => section.id)).toEqual([nuts.id, 'shots', 'sets', 'spirits']);
    expect(sections[0]).toEqual({ id: nuts.id, ...changed, categories: [] });
  });
});

describe('GET /public/categories: its old keys, for the site from before #60', () => {
  it('give the Categories of the Section with that id, whatever it is named or slugged now', async () => {
    const { api } = await asAdmin();
    await addCategory(api, categoryAt('shots', 'shots', 1));
    const renamed = { ...sectionAsSent(STARTING_SECTIONS[0]!), slug: 'shot-glasses', name: { bg: 'Шотчета', en: 'Shot glasses' } };
    await editSection({ api, id: 'shots', section: renamed });

    const { body } = await api.get('/public/categories');

    expect(body.shots.map((category: { slug: string }) => category.slug)).toEqual(['shots']);
  });

  it('leave out a Category in a Section an Admin added', async () => {
    const { api } = await asAdmin();
    const nuts = await addSection({ api, section: NUTS });
    await addCategory(api, categoryAt(nuts.id, 'cashews', 1));

    const { body } = await api.get('/public/categories');

    expect([body.shots, body.sets, body.spirits]).toEqual([[], [], []]);
  });

  it('give an empty list once that Section is deleted', async () => {
    const { api, authorization } = await asAdmin();
    expectStatus(await api.delete('/admin/sections/sets').set('Authorization', authorization), 204);

    const { body } = await api.get('/public/categories');

    expect(body.sets).toEqual([]);
    expect(body.sections.map((section: { id: string }) => section.id)).toEqual(['shots', 'spirits']);
  });
});
