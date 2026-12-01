// #48 Special nights, slice 2 of 4 (#46): a night's menu, built in the admin panel's «Специални вечери» form and saved
// with the rest of the night in one Save. Own groups, each with lines of its own (MenuItems: a name, a note, a price
// that may be unconfirmed, hidden or not); Picks from the regular menu, a Cocktail (Signature or Classic) perhaps at a
// Night price, or a whole Category; each part in the Admin's order. Guests see the parts in a fixed order (the menu
// page, while the night is on), which the form keeps too. The panel speaks Bulgarian only. Nothing here switches a
// night on, so nothing reaches the guest site: tests/49-special-night-on.spec.js does (#49).
//
// Every test changes content, so each runs against a backend of its own (the privateBackend fixture, tests/backend.js).
const { test, expect } = require('./backend');
const H = require('./helpers');

const ADMIN = '/admin/';

const section = page => page.getByRole('region', { name: 'Специални вечери' });
const form = page => section(page).getByRole('form', { name: /специална вечер/ });
const list = page => section(page).getByRole('list', { name: /^Вечерите/ });
/** The row of the night whose Bulgarian title is `title`, exactly. */
const row = ({ page, title }) => list(page).getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });
/** One of the form's lists of Picks: «Авторски коктейли», «Класически коктейли» or «Категории». */
const picked = ({ page, part }) => form(page).getByRole('list', { name: part, exact: true });
/** The row of `name` in a list of Picks. */
const pickRow = ({ page, part, name }) => picked({ page, part }).getByRole('listitem').filter({ hasText: name });

/** A Negroni, a Classic cocktail, as the admin panel sends it (the seed has none). */
const NEGRONI = {
  slug: 'negroni', name: 'Negroni', signature: false, slogan: null, description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin', volumeMl: 120, price: 900, accentColour: null, featured: false, hidden: false, position: 1
};
const HALLOWEEN = { title: { bg: 'Хелоуин', en: 'Halloween' } };

/** Sign in to the panel on `backend`'s data and open its Special nights section. */
async function openNights({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
  await expect(section(page).getByRole('heading', { level: 1 })).toHaveText('Специални вечери');
  await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
}

/**
 * Type a MenuItem into its group of fields (`item`): its name in both languages and its price, as typed. The Bulgarian
 * name goes last: the group is named by it, so a locator by its old name finds it no more.
 */
async function fillItem({ item, bg, en, price }) {
  await item.getByLabel('Име на английски').fill(en);
  await item.getByLabel('Цена, €').fill(price);
  await item.getByLabel('Име на български').fill(bg);
}

/** Pick `name` from the regular menu: from the Cocktails' list or the Categories' (`from`), then its «Добави …». */
async function pick({ page, from, name }) {
  await form(page).getByLabel(from, { exact: true }).selectOption({ label: name });
  await form(page).getByRole('button', { name: from === 'Коктейл от менюто' ? 'Добави коктейла' : 'Добави категорията' }).click();
}

/** The ids of the regular menu's Cocktails and Categories, by their names (a Category's Bulgarian one). */
async function idsOf(backend) {
  const cocktails = await backend.callAsAdmin({ path: '/admin/cocktails' });
  const categories = await backend.callAsAdmin({ path: '/admin/categories' });
  return Object.fromEntries([...cocktails.map(c => [c.name, c.id]), ...categories.map(c => [c.name.bg, c.id])]);
}

test.describe("the admin panel: a Special night's menu", () => {
  test('an admin adds two Own groups, one with two lines, picks a Signature cocktail at a Night price, a Classic one and Categories, orders the groups, the lines and the picks, saves, and finds them all on reload', async ({ page, privateBackend }) => {
    await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: NEGRONI });
    await privateBackend.addSpecialNight(HALLOWEEN);
    await openNights({ page, backend: privateBackend });
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const f = form(page);
    await expect(f).toHaveAccessibleName('Промяна на специална вечер');
    /** Every Own group's fields, in the form's order. */
    const ownGroups = f.getByRole('group', { name: /^Група \d+\./ });
    /** The Own group named `bg`, wherever it is in the list. */
    const ownGroup = bg => f.getByRole('group', { name: new RegExp(`^Група \\d+\\. ${bg}$`) });

    // an Own group, with two lines: the second's price not confirmed yet
    await f.getByRole('button', { name: 'Добави група' }).click();
    const group = f.getByRole('group', { name: /^Група 1\./ });
    await group.getByLabel('Име на групата на български').fill('Отвари');
    await group.getByLabel('Име на групата на английски').fill('Potions');
    await expect(group).toHaveAccessibleName('Група 1. Отвари');
    const potions = ownGroup('Отвари');
    await potions.getByRole('button', { name: 'Добави ред' }).click();
    await fillItem({ item: potions.getByRole('group', { name: '1. нов ред' }), bg: 'Вещерска отвара', en: 'Witch’s brew', price: '8' });
    await potions.getByRole('button', { name: 'Добави ред' }).click();
    await fillItem({ item: potions.getByRole('group', { name: '2. нов ред' }), bg: 'Кървава луна', en: 'Blood moon', price: '' });
    // and a second, with one line
    await f.getByRole('button', { name: 'Добави група' }).click();
    const second = f.getByRole('group', { name: /^Група 2\./ });
    await second.getByLabel('Име на групата на английски').fill('Shots');
    await second.getByLabel('Име на групата на български').fill('Шотове');
    const shots = ownGroup('Шотове');
    await shots.getByRole('button', { name: 'Добави ред' }).click();
    await fillItem({ item: shots.getByRole('group', { name: '1. нов ред' }), bg: 'Призрак', en: 'Ghost', price: '5' });

    // the groups ordered, and the lines of one: the focus stays on the moved one's arrows, at its new place
    await f.getByRole('button', { name: 'По-нагоре: „Шотове“' }).click();
    await expect(f.getByRole('button', { name: 'По-надолу: „Шотове“' })).toBeFocused();
    await potions.getByRole('button', { name: 'По-нагоре: „Кървава луна“' }).click();
    await expect(potions.getByRole('button', { name: 'По-надолу: „Кървава луна“' })).toBeFocused();
    await expect(ownGroups).toHaveCount(2);
    await expect(ownGroups.first()).toHaveAccessibleName('Група 1. Шотове');
    await expect(ownGroups.last()).toHaveAccessibleName('Група 2. Отвари');
    await expect(potions.getByRole('group', { name: /^\d+\. / }).first()).toHaveAccessibleName('1. Кървава луна');

    // Picks: two Signature cocktails, a Classic one and two Categories, each part in a list of its own
    for (const name of ['Tarator', 'Blue’s’our', 'Negroni']) await pick({ page, from: 'Коктейл от менюто', name });
    for (const name of ['Джин', 'Текила']) await pick({ page, from: 'Категория от менюто', name });
    await expect(picked({ page, part: 'Авторски коктейли' }).getByRole('listitem')).toHaveText([/Tarator/, /Blue’s’our/]);
    await expect(picked({ page, part: 'Класически коктейли' }).getByRole('listitem')).toHaveText([/Negroni/]);
    await expect(picked({ page, part: 'Категории' }).getByRole('listitem')).toHaveText([/Джин/, /Текила/]);
    // a Cocktail picked is no longer offered
    await expect(f.getByLabel('Коктейл от менюто', { exact: true }).getByRole('option', { name: 'Tarator' })).toHaveCount(0);

    // a Night price for Tarator; then each part ordered
    await pickRow({ page, part: 'Авторски коктейли', name: 'Tarator' }).getByLabel(/^Цена за вечерта/).fill('8,50');
    await picked({ page, part: 'Авторски коктейли' }).getByRole('button', { name: 'По-нагоре: „Blue’s’our“' }).click();
    await picked({ page, part: 'Категории' }).getByRole('button', { name: 'По-нагоре: „Текила“' }).click();
    await expect(picked({ page, part: 'Авторски коктейли' }).getByRole('listitem')).toHaveText([/Blue’s’our/, /Tarator/]);
    await expect(picked({ page, part: 'Категории' }).getByRole('listitem')).toHaveText([/Текила/, /Джин/]);

    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();

    // kept as the form had it: the groups and their lines in the Admin's order; the picks in the fixed order of the
    // parts (Signature, Classic, Categories), each part in the Admin's
    const id = await idsOf(privateBackend);
    const [stored] = await privateBackend.callAsAdmin({ path: '/admin/special-nights' });
    const line = ({ bg, en, price }) => ({ id: expect.any(String), name: { bg, en }, note: null, price, hidden: false });
    expect(stored.menu).toEqual({
      ownGroups: [
        { id: expect.any(String), name: { bg: 'Шотове', en: 'Shots' }, servingSize: null, items: [line({ bg: 'Призрак', en: 'Ghost', price: 500 })] },
        {
          id: expect.any(String),
          name: { bg: 'Отвари', en: 'Potions' },
          servingSize: null,
          items: [line({ bg: 'Кървава луна', en: 'Blood moon', price: null }), line({ bg: 'Вещерска отвара', en: 'Witch’s brew', price: 800 })]
        }
      ],
      picks: [
        { kind: 'cocktail', id: id['Blue’s’our'], nightPrice: null },
        { kind: 'cocktail', id: id.Tarator, nightPrice: 850 },
        { kind: 'cocktail', id: id.Negroni, nightPrice: null },
        { kind: 'category', id: id['Текила'], nightPrice: null },
        { kind: 'category', id: id['Джин'], nightPrice: null }
      ]
    });

    // and all of it is there on reload, in that order
    await page.reload();
    await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    await expect(ownGroups).toHaveCount(2);
    await expect(ownGroups.first()).toHaveAccessibleName('Група 1. Шотове');
    await expect(shots.getByLabel('Име на групата на английски')).toHaveValue('Shots');
    await expect(shots.getByRole('group', { name: '1. Призрак' }).getByLabel('Цена, €')).toHaveValue('5');
    await expect(ownGroups.last()).toHaveAccessibleName('Група 2. Отвари');
    await expect(potions.getByLabel('Име на групата на английски')).toHaveValue('Potions');
    await expect(potions.getByRole('group', { name: /^\d+\. / })).toHaveCount(2);
    await expect(potions.getByRole('group', { name: '1. Кървава луна' }).getByLabel('Цена, €')).toHaveValue('');
    await expect(potions.getByRole('group', { name: '2. Вещерска отвара' }).getByLabel('Цена, €')).toHaveValue('8');
    await expect(picked({ page, part: 'Авторски коктейли' }).getByRole('listitem')).toHaveText([/Blue’s’our/, /Tarator/]);
    await expect(pickRow({ page, part: 'Авторски коктейли', name: 'Tarator' }).getByLabel(/^Цена за вечерта/)).toHaveValue('8,50');
    await expect(pickRow({ page, part: 'Авторски коктейли', name: 'Blue’s’our' }).getByLabel(/^Цена за вечерта/)).toHaveValue('');
    await expect(picked({ page, part: 'Класически коктейли' }).getByRole('listitem')).toHaveText([/Negroni/]);
    await expect(picked({ page, part: 'Категории' }).getByRole('listitem')).toHaveText([/Текила/, /Джин/]);
  });

  test('at 375 px: a group with no name, a price and a Night price that can’t be read are named under their fields before anything is sent; nothing runs off the side, and the axe scan passes', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await privateBackend.addSpecialNight(HALLOWEEN);
    await openNights({ page, backend: privateBackend });
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const f = form(page);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

    await f.getByRole('button', { name: 'Добави група' }).click();
    const group = f.getByRole('group', { name: /^Група 1\./ });
    await group.getByRole('button', { name: 'Добави ред' }).click();
    await fillItem({ item: group.getByRole('group', { name: '1. нов ред' }), bg: 'Отвара', en: 'Potion', price: 'осем' });
    await pick({ page, from: 'Коктейл от менюто', name: 'Tarator' });
    await pick({ page, from: 'Категория от менюто', name: 'Джин' });
    await pickRow({ page, part: 'Авторски коктейли', name: 'Tarator' }).getByLabel(/^Цена за вечерта/).fill('евтино');
    const sent = [];
    page.on('request', r => { if (r.method() === 'PUT') sent.push(r.url()); });

    await f.getByRole('button', { name: 'Запази промените' }).click();

    await expect(group.getByLabel('Име на групата на български')).toHaveAccessibleDescription('Напиши името на групата на български.');
    await expect(group.getByLabel('Име на групата на български')).toBeFocused();
    await expect(group.getByLabel('Име на групата на английски')).toHaveAccessibleDescription('Напиши името на групата на английски.');
    await expect(group.getByRole('group', { name: '1. Отвара' }).getByLabel('Цена, €')).toHaveAccessibleDescription(/^Напиши цена в евро/);
    await expect(pickRow({ page, part: 'Авторски коктейли', name: 'Tarator' }).getByLabel(/^Цена за вечерта/))
      .toHaveAccessibleDescription(/Напиши цената за вечерта в евро, например 8 или 8,50, или остави празно за цената от менюто\.$/);
    expect(sent, 'nothing sent').toEqual([]);
    expect(await fits(), 'no sideways scroll, the errors showing').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    // fixed, it saves
    await group.getByLabel('Име на групата на български').fill('Отвари');
    await group.getByLabel('Име на групата на английски').fill('Potions');
    await group.getByRole('group', { name: '1. Отвара' }).getByLabel('Цена, €').fill('8');
    await pickRow({ page, part: 'Авторски коктейли', name: 'Tarator' }).getByLabel(/^Цена за вечерта/).fill('');
    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    const [stored] = await privateBackend.callAsAdmin({ path: '/admin/special-nights' });
    expect(stored.menu.picks.map(p => [p.kind, p.nightPrice])).toEqual([['cocktail', null], ['category', null]]);
    expect(stored.menu.ownGroups.map(g => g.name.en)).toEqual(['Potions']);
  });

  test('back from another section, the form knows the bar\'s menu as it is now: a Cocktail deleted there is let go, one added there is offered, and the night saves', async ({ page, privateBackend }) => {
    const negroni = await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: NEGRONI });
    const id = await idsOf(privateBackend);
    await privateBackend.addSpecialNight({
      ...HALLOWEEN,
      menu: { ownGroups: [], picks: [{ kind: 'cocktail', id: negroni.id, nightPrice: null }, { kind: 'category', id: id['Джин'], nightPrice: null }] }
    });
    await openNights({ page, backend: privateBackend });
    const nav = name => page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name }).click();

    // in the Cocktails section meanwhile: the Negroni deleted, a Daiquiri added
    await nav('Коктейли');
    await expect(page.getByRole('region', { name: 'Коктейли' })).toBeVisible();
    await privateBackend.callAsAdmin({ method: 'DELETE', path: `/admin/cocktails/${negroni.id}` });
    await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: { ...NEGRONI, slug: 'daiquiri', name: 'Daiquiri', baseSpirit: 'rum', position: 2 } });
    await nav('Специални вечери');
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const f = form(page);

    await expect(f.getByLabel('Коктейл от менюто', { exact: true }).getByRole('option', { name: 'Daiquiri' }), 'offered').toHaveCount(1);
    await expect(f.getByLabel('Коктейл от менюто', { exact: true }).getByRole('option', { name: 'Negroni' })).toHaveCount(0);
    await expect(picked({ page, part: 'Класически коктейли' }), 'the Negroni let go').toBeHidden();
    await expect(picked({ page, part: 'Категории' }).getByRole('listitem')).toHaveText([/Джин/]);
    await f.getByRole('button', { name: 'Запази промените' }).click();

    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    const [stored] = await privateBackend.callAsAdmin({ path: '/admin/special-nights' });
    expect(stored.menu.picks).toEqual([{ kind: 'category', id: id['Джин'], nightPrice: null }]);
  });

  test('a group and a Pick are taken off with «Премахни» and «Махни», and a night saved with no menu is kept as a draft', async ({ page, privateBackend }) => {
    const id = await idsOf(privateBackend);
    await privateBackend.addSpecialNight({
      ...HALLOWEEN,
      menu: { ownGroups: [{ id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: null, items: [] }], picks: [{ kind: 'category', id: id['Джин'], nightPrice: null }] }
    });
    await openNights({ page, backend: privateBackend });
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const f = form(page);

    await f.getByRole('group', { name: 'Група 1. Отвари' }).getByRole('button', { name: 'Премахни групата „Отвари“' }).click();
    await pickRow({ page, part: 'Категории', name: 'Джин' }).getByRole('button', { name: 'Махни „Джин“' }).click();
    await expect(f.getByRole('group', { name: /^Група/ })).toHaveCount(0);
    await expect(f.getByLabel('Категория от менюто', { exact: true }).getByRole('option', { name: 'Джин' }), 'offered again').toHaveCount(1);
    await f.getByRole('button', { name: 'Запази промените' }).click();

    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    const [stored] = await privateBackend.callAsAdmin({ path: '/admin/special-nights' });
    expect(stored.menu).toEqual({ ownGroups: [], picks: [] });
  });
});

test.describe('the guest site', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');
    test(`${menu.name}: a Special night with a menu changes nothing: the regular menu, none of the night's own lines`, async ({ page, privateBackend }) => {
      const brew = { id: null, name: { bg: 'Вещерска отвара', en: 'Witch’s brew' }, note: null, price: 800, hidden: false };
      const tarator = (await privateBackend.callAsAdmin({ path: '/admin/cocktails' })).find(c => c.slug === 'tarator');
      await privateBackend.addSpecialNight({
        ...HALLOWEEN,
        menu: { ownGroups: [{ id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: null, items: [brew] }], picks: [{ kind: 'cocktail', id: tarator.id, nightPrice: 100 }] }
      });
      await H.openPage(page, menu.path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(lang === 'bg' ? 'Меню' : 'Menu');
      for (const text of ['Отвари', 'Potions', 'Вещерска отвара', 'Witch’s brew']) await expect(page.getByText(text)).toHaveCount(0);
      // Tarator, picked at a Night price of 1 €, keeps its own price on the regular menu
      expect(tarator.price % 100, 'a whole number of euros, as written below').toBe(0);
      await expect(page.locator('article#tarator .price')).toHaveText(lang === 'bg' ? `${tarator.price / 100} €` : `€${tarator.price / 100}`);
    });
  }
});
