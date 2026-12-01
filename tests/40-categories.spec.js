// #40 Shots, sets and spirits come from the backend. The menu page shows them from GET /public/categories: the shots
// heading's count and price, the pours, every row with its note, "—" for a price the bar hasn't confirmed, the
// category bar and the menu's structured data. The admin panel's Categories section edits them. Both languages.
const { test, expect, closedBackendUrl, sharedBackendUrl } = require('./backend');
const H = require('./helpers');

const MENU = { bg: H.page('bg', 'menu'), en: H.page('en', 'menu') };

test.describe('the menu pages hold no menu rows', () => {
  for (const lang of ['bg', 'en']) {
    test(`${MENU[lang].name}: no shot, set or drink is written into the page: every one comes from the backend`, async ({ request }) => {
      const html = await (await request.get(MENU[lang].path)).text();
      const menu = await (await request.get(`${sharedBackendUrl()}/public/categories`)).json();
      const items = Object.values(menu).flat().flatMap(category => category.items);
      expect(items.length, 'the seeded menu').toBeGreaterThan(30);
      const texts = items.flatMap(item => [item.name[lang], ...(item.note ? [item.note[lang]] : [])]);
      expect(texts.filter(text => html.includes(text)), 'names and notes written into the page').toEqual([]);
    });
  }
});

/** Change categories on `backend` the way the admin panel does: each named by its slug in `changes` is read from the
 *  admin list, changed by its function and saved whole (a save replaces the category, its items included). */
async function editCategories({ backend, changes }) {
  const all = await backend.callAsAdmin({ path: '/admin/categories' });
  for (const [slug, change] of Object.entries(changes)) {
    const { id, ...category } = all.find(c => c.slug === slug);
    await backend.callAsAdmin({ method: 'PUT', path: `/admin/categories/${id}`, body: change(category) });
  }
}
/** Each of a category's items as `change` makes it, by its English name: { 'B-68': item => ({ ...item, price: 450 }) }. */
const changeItems = changes => category => ({
  ...category,
  items: category.items.map(item => (changes[item.name.en] ? changes[item.name.en](item) : item))
});
const hide = item => ({ ...item, hidden: true });

const IVORY = 'rgb(243, 235, 221)';
const shotsHeading = ({ page, name }) => page.getByRole('region', { name }).getByRole('heading', { level: 2 });
/** A row of the menu: its name and what stands beside it (the price, then the note), as a guest reads it. */
const rowOf = ({ section, name }) => section.getByText(name, { exact: true }).locator('xpath=..');

test.describe('the shots heading follows the data', () => {
  test('its count leaves out the hidden shots; one price for all reads "each", several read "from … to"; an unconfirmed one is a dash', async ({ page, privateBackend }) => {
    await editCategories({
      backend: privateBackend,
      changes: { shots: changeItems({ 'Adios': hide, 'B-68': item => ({ ...item, price: 450 }), 'B-52': item => ({ ...item, price: null }) }) }
    });
    for (const [lang, heading, b68] of [['bg', '20 шота от 3 до 4,50 €.', '4,50 €'], ['en', '20 shots, €3 to €4.50.', '€4.50']]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(shotsHeading({ page, name: heading })).toHaveText(heading);
      const shots = page.getByRole('region', { name: heading });
      await expect(shots.getByText('Adios', { exact: true }), 'a hidden shot').toHaveCount(0);
      await expect(rowOf({ section: shots, name: 'B-68' })).toContainText(b68);
      // a price not confirmed yet: a dash where the price goes, in plain ivory, not the prices' gold
      const dash = rowOf({ section: shots, name: 'B-52' }).getByText('—', { exact: true });
      await expect(dash).toBeVisible();
      expect(await dash.evaluate(el => getComputedStyle(el).color)).toBe(IVORY);
    }
  });

  test('one shot reads in the singular, and the pour in the kicker and the lede is the shots\' own', async ({ page, privateBackend }) => {
    await editCategories({
      backend: privateBackend,
      changes: {
        shots: category => ({
          ...category,
          servingSize: { bg: '30 ml', en: '30 ml' },
          items: category.items.map(item => ({ ...item, hidden: item.name.en !== 'Hammer' }))
        })
      }
    });
    for (const [lang, heading, lede] of [
      ['bg', '1 шот. Всеки е 3 €.', 'По 30 ml. Сетовете са отделно, най-долу.'],
      ['en', '1 shot. Every one is €3.', '30 ml each. The sets are separate, at the bottom.']
    ]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const shots = page.getByRole('region', { name: heading });
      await expect(shots.getByRole('heading', { level: 2 })).toHaveText(heading);
      await expect(shots.getByText('30 ml', { exact: true }), 'the kicker').toBeVisible();
      await expect(shots.getByText(lede, { exact: true })).toBeVisible();
      await expect(shots.getByText('25 ml', { exact: false })).toHaveCount(0);
    }
  });

  test('with every shot hidden the section has no heading, kicker or lede of its own: the sets show alone, under their name', async ({ page, privateBackend }) => {
    await editCategories({ backend: privateBackend, changes: { shots: category => ({ ...category, items: category.items.map(hide) }) } });
    for (const [lang, sets, set] of [['bg', 'Сетове', 'Booster Dose · 6 шота'], ['en', 'Sets', 'Booster Dose · 6 shots']]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const shots = page.locator('#shots');
      await expect(shots.getByRole('heading')).toHaveText([sets]);
      await expect(shots.getByText('25 ml', { exact: false }), 'the shots\' pour').toBeHidden();
      await expect(shots.getByText(lang === 'bg' ? 'Сетовете са отделно' : 'The sets are separate', { exact: false })).toBeHidden();
      await expect(shots.getByText(set, { exact: true })).toBeVisible();
    }
  });

  test('with every set hidden the lede gives the pour alone', async ({ page, privateBackend }) => {
    await editCategories({ backend: privateBackend, changes: { sets: category => ({ ...category, items: category.items.map(hide) }) } });
    for (const [lang, heading, lede] of [['bg', '21 шота. Всеки е 3 €.', 'По 25 ml.'], ['en', '21 shots. Every one is €3.', '25 ml each.']]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const shots = page.getByRole('region', { name: heading });
      await expect(shots.getByText(lede, { exact: true })).toBeVisible();
      await expect(shots.getByRole('heading', { level: 3 })).toHaveCount(0);
    }
  });
});

/** A new item, as the admin panel sends one: no id yet, shown to guests. */
const newItem = ({ name, note = null, price }) => ({ id: null, name, note, price, hidden: false });
const both = text => ({ bg: text, en: text });
const addCategory = ({ backend, category }) => backend.callAsAdmin({ method: 'POST', path: '/admin/categories', body: category });
const catbar = ({ page, lang }) => page.getByRole('navigation', { name: lang === 'bg' ? 'Категории' : 'Categories' });

test.describe('the spirits heading and the sections\' groups follow the data', () => {
  test('the pour sentence gives the pour most spirits share and tequila\'s own', async ({ page, privateBackend }) => {
    const pour = text => category => ({ ...category, servingSize: both(text) });
    await editCategories({
      backend: privateBackend,
      changes: { vodka: pour('40 ml'), gin: pour('40 ml'), whisky: pour('40 ml'), irish: pour('40 ml'), bourbon: pour('40 ml'), tequila: pour('20 ml') }
    });
    for (const [lang, heading] of [['bg', 'Уиски, джин, вино, бира. Мерим по 40 ml, текилата по 20.'], ['en', 'Whisky, gin, wine, beer. We pour 40 ml, tequila 20.']]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(page.getByRole('region', { name: heading }).getByRole('heading', { level: 2 })).toHaveText(heading);
    }
  });

  test('a second category in the shots or the sets is another group of the section, under its name, and the shots heading counts every shot', async ({ page, privateBackend }) => {
    await addCategory({
      backend: privateBackend,
      category: {
        slug: 'hot-shots', section: 'shots', name: { bg: 'Горещи шотове', en: 'Hot shots' }, servingSize: null, position: 2,
        items: [newItem({ name: both('Inferno'), note: { bg: 'абсент, Tabasco', en: 'absinthe, Tabasco' }, price: 300 })]
      }
    });
    await addCategory({
      backend: privateBackend,
      category: {
        slug: 'big-sets', section: 'sets', name: { bg: 'Големи сетове', en: 'Big sets' }, servingSize: null, position: 2,
        items: [newItem({ name: { bg: 'Party Pack · 12 шота', en: 'Party Pack · 12 shots' }, price: 3000 })]
      }
    });
    for (const [lang, heading, names] of [
      ['bg', '22 шота. Всеки е 3 €.', ['Горещи шотове', 'Сетове', 'Големи сетове']],
      ['en', '22 shots. Every one is €3.', ['Hot shots', 'Sets', 'Big sets']]
    ]) {
      await H.openPage(page, MENU[lang].path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const shots = page.getByRole('region', { name: heading });
      await expect(shots.getByRole('heading', { level: 3 })).toHaveText(names);
      await expect(rowOf({ section: shots, name: 'Inferno' })).toContainText(lang === 'bg' ? 'абсент, Tabasco' : 'absinthe, Tabasco');
      await expect(rowOf({ section: shots, name: lang === 'bg' ? 'Party Pack · 12 шота' : 'Party Pack · 12 shots' })).toContainText(lang === 'bg' ? '30 €' : '€30');
      // still the one chip for the whole section, and none for the sets
      await expect(catbar({ page, lang }).getByRole('link')).toHaveCount(12);
    }
  });

  test('a spirits category whose slug is an id the page has already is listed, with no id or chip of its own', async ({ page, privateBackend }) => {
    await addCategory({
      backend: privateBackend,
      category: {
        slug: 'nx0', section: 'spirits', name: { bg: 'Ракия', en: 'Rakia' }, servingSize: both('50 ml'), position: 11,
        items: [newItem({ name: both('Burgas 63'), price: 400 })]
      }
    });
    await H.openPage(page, MENU.bg.path, { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    await expect(page.locator('#spirits details').last().locator('summary')).toContainText('Ракия');
    await expect(page.locator('[id="nx0"]'), 'the NX0 strip keeps its id').toHaveCount(1);
    await expect(page.locator('[id="nx0"]')).toHaveAccessibleName('Касовата бележка тук струва нещо.');
    await expect(catbar({ page, lang: 'bg' }).getByRole('link', { name: 'Ракия' })).toHaveCount(0);
  });
});

/* ---------- the admin panel's Categories section (Bulgarian only) ---------- */
const ADMIN = '/admin/';
const categoriesSection = page => page.getByRole('region', { name: 'Категории' });
const sectionList = ({ page, name }) => categoriesSection(page).getByRole('list', { name, exact: true });
/** A category's row in its section's list, by its Bulgarian name. */
const categoryRow = ({ page, section, name }) => sectionList({ page, name: section }).getByRole('listitem').filter({ hasText: name });
const categoryForm = page => categoriesSection(page).getByRole('form', { name: /категория/ });
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** One of the category's items in the form, by the Bulgarian name it had when the form was opened. */
const itemGroup = ({ page, name }) => categoryForm(page).getByRole('group', { name: new RegExp(`^\\d+\\. ${escapeRegExp(name)}$`) });
const said = page => categoriesSection(page).getByRole('status');

/** Open the panel on `backend`, sign in and go to the Categories section, with its lists loaded. */
async function openCategories({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Категории' }).click();
  await expect(sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).toHaveCount(10);
}

/** What the public BG menu shows of the categories: the spirits accordions (their ids), the chips after the fixed two,
 *  the spirits the menu's structured data lists, and the shots section. */
async function publicMenu({ page, backend }) {
  await H.openPage(page, MENU.bg.path, { backend: backend.url });
  await H.waitUntilFilled(page);
  const data = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).find(b => b['@type'] === 'Menu');
  return {
    accordions: await page.locator('#spirits details').evaluateAll(ds => ds.map(d => d.id)),
    chips: (await catbar({ page, lang: 'bg' }).getByRole('link').allTextContents()).slice(2),
    structured: data.hasMenuSection.find(s => s.url.endsWith('#spirits')).hasMenuSection.map(s => s.name),
    shots: page.locator('#shots')
  };
}

test.describe('the admin panel\'s Categories section', () => {
  test('an admin hides an item and moves a category up, and the public menu follows', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    // the Scotch whisky one place up, above the tequila: the order is saved as it is moved
    await categoryRow({ page, section: 'Спиртни напитки', name: 'Шотландско уиски' }).getByRole('button', { name: 'По-нагоре: „Шотландско уиски“' }).click();
    await expect(said(page)).toHaveText('Подредбата е запазена.');
    await expect(sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem').nth(2)).toContainText('Шотландско уиски');
    // Adios hidden: out of stock, kept for later
    await categoryRow({ page, section: 'Шотове', name: 'Шотове' }).getByRole('button', { name: 'Промени' }).click();
    await itemGroup({ page, name: 'Adios' }).getByLabel('Скрит от сайта').check();
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said(page)).toHaveText('Промените са запазени.');
    await expect(categoryRow({ page, section: 'Шотове', name: 'Шотове' })).toContainText('1 скрит');

    const menu = await publicMenu({ page, backend: privateBackend });
    expect(menu.accordions).toEqual(['vodka', 'gin', 'whisky', 'tequila', 'irish', 'bourbon', 'digestif', 'wine', 'beer', 'soft']);
    const names = ['Водка', 'Джин', 'Шотландско уиски', 'Текила', 'Ирландско уиски', 'Бърбън', 'Дижестив', 'Вино', 'Бира', 'Безалкохолни'];
    expect(menu.chips).toEqual(names);
    expect(menu.structured).toEqual(names);
    await expect(menu.shots.getByRole('heading', { level: 2 })).toHaveText('20 шота. Всеки е 3 €.');
    await expect(menu.shots.getByText('Adios', { exact: true })).toHaveCount(0);
    await expect(menu.shots.getByText('B-68', { exact: true })).toBeVisible();
  });

  test('a hidden item is named in its category\'s row, and one click on «Покажи» puts it back on the menu', async ({ page, privateBackend }) => {
    await editCategories({ backend: privateBackend, changes: { shots: changeItems({ 'Adios': hide }) } });
    await openCategories({ page, backend: privateBackend });
    const shots = categoryRow({ page, section: 'Шотове', name: 'Шотове' });
    await expect(shots).toContainText('Скрит от сайта: Adios');
    await shots.getByRole('button', { name: 'Покажи „Adios“' }).click();
    await expect(said(page)).toHaveText('„Adios“ отново се показва на сайта.');
    // the button is gone with the list rebuilt: the keyboard goes on from the answer
    await expect(said(page)).toBeFocused();
    await expect(shots.getByRole('button', { name: /^Покажи/ })).toHaveCount(0);
    await expect(shots).not.toContainText('скрит');

    const menu = await publicMenu({ page, backend: privateBackend });
    await expect(menu.shots.getByRole('heading', { level: 2 })).toHaveText('21 шота. Всеки е 3 €.');
    await expect(menu.shots.getByText('Adios', { exact: true })).toBeVisible();
  });

  test('a move whose second save is refused, the first gone through, says the order may be saved only in part', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    // the Scotch whisky up: it is saved at the tequila's place, then the tequila at its old one, which the server refuses
    const saves = [];
    await page.route(`${privateBackend.url}/admin/categories/*`, route => {
      if (route.request().method() !== 'PUT') return route.continue();
      saves.push(route.request().postDataJSON().slug);
      return saves.length < 2
        ? route.continue()
        : route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' } });
    });
    await categoryRow({ page, section: 'Спиртни напитки', name: 'Шотландско уиски' }).getByRole('button', { name: 'По-нагоре: „Шотландско уиски“' }).click();
    await expect(said(page)).toHaveText('Подредбата може да е запазена само отчасти: сървърът отказа. Опитай пак след малко.');
    expect(saves).toEqual(['whisky', 'tequila']);
    await expect(sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).toHaveCount(10);
  });

  test('while a move is being saved, «Покажи» waits: a second save of the category at its old place never crosses the move', async ({ page, privateBackend }) => {
    await editCategories({ backend: privateBackend, changes: { gin: changeItems({ 'Rocu': hide }) } });
    await openCategories({ page, backend: privateBackend });
    // the gin up, above the vodka; its save is held until «Покажи» has been clicked
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const saves = [];
    await page.route(`${privateBackend.url}/admin/categories/*`, async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const { slug, position } = route.request().postDataJSON();
      saves.push(`${slug} ${position}`);
      if (saves.length === 1) await held;
      return route.continue();
    });
    const gin = categoryRow({ page, section: 'Спиртни напитки', name: 'Джин' });
    await gin.getByRole('button', { name: 'По-нагоре: „Джин“' }).click();
    await expect.poll(() => saves).toEqual(['gin 1']);
    await gin.getByRole('button', { name: 'Покажи „Rocu“' }).click();
    release();
    await expect(said(page)).toHaveText('Подредбата е запазена.');
    expect(saves, 'the move\'s two saves, and nothing in between').toEqual(['gin 1', 'vodka 2']);
    await expect(gin).toContainText('Скрит от сайта: Rocu');

    // with the move done, the click goes through, and the gin keeps its new place
    await gin.getByRole('button', { name: 'Покажи „Rocu“' }).click();
    await expect(said(page)).toHaveText('„Rocu“ отново се показва на сайта.');
    const menu = await publicMenu({ page, backend: privateBackend });
    expect(menu.accordions.slice(0, 2)).toEqual(['gin', 'vodka']);
    await expect(page.locator('#gin').getByText('Rocu', { exact: true })).toBeVisible();
  });

  test('with its category open in the form, «Покажи» unticks the item there too, so saving the form keeps it on the site', async ({ page, privateBackend }) => {
    await editCategories({ backend: privateBackend, changes: { shots: changeItems({ 'Adios': hide }) } });
    await openCategories({ page, backend: privateBackend });
    const shots = categoryRow({ page, section: 'Шотове', name: 'Шотове' });
    await shots.getByRole('button', { name: 'Промени' }).click();
    await expect(itemGroup({ page, name: 'Adios' }).getByLabel('Скрит от сайта')).toBeChecked();
    await shots.getByRole('button', { name: 'Покажи „Adios“' }).click();
    await expect(itemGroup({ page, name: 'Adios' }).getByLabel('Скрит от сайта')).not.toBeChecked();
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said(page)).toHaveText('Промените са запазени.');
    await expect(shots).not.toContainText('скрит');
  });
});


test.describe('adding, changing and deleting categories', () => {
  const own = page => categoryForm(page).getByRole('group', { name: 'Категорията' });
  /** A new item at the end of the form's list, its Bulgarian name typed first (it names the item's group). */
  async function addItem({ page, bg, en, noteBg = '', noteEn = '', price = '' }) {
    await categoryForm(page).getByRole('button', { name: 'Добави ред' }).click();
    await categoryForm(page).getByRole('group', { name: /^\d+\. нов ред$/ }).getByLabel('Име на български').fill(bg);
    const item = itemGroup({ page, name: bg });
    await item.getByLabel('Име на английски').fill(en);
    await item.getByLabel('Бележка на български').fill(noteBg);
    await item.getByLabel('Бележка на английски').fill(noteEn);
    await item.getByLabel('Цена, €').fill(price);
  }

  test('a new category: its slug comes from the English name and can be changed; an empty price is unconfirmed, a dash on the menu', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    await own(page).getByLabel('Раздел').selectOption({ label: 'Спиртни напитки' });
    await own(page).getByLabel('Име на български').fill('Тъмен ром');
    await own(page).getByLabel('Име на английски').fill('Dark rum');
    await expect(own(page).getByLabel('Адрес в менюто')).toHaveValue('dark-rum');
    // made as a cocktail's is: an apostrophe is dropped, not turned into a dash
    await own(page).getByLabel('Име на английски').fill('Blue’s Crème rum');
    await expect(own(page).getByLabel('Адрес в менюто')).toHaveValue('blues-creme-rum');
    await own(page).getByLabel('Адрес в менюто').fill('rum');
    await own(page).getByLabel('Име на английски').fill('Dark rums');
    await expect(own(page).getByLabel('Адрес в менюто'), 'a slug typed by hand stays').toHaveValue('rum');
    await own(page).getByLabel('Мярка на български').fill('50 ml');
    await own(page).getByLabel('Мярка на английски').fill('50 ml');
    await addItem({ page, bg: 'Havana Club 7', en: 'Havana Club 7', price: '6' });
    await addItem({ page, bg: 'Diplomático Reserva', en: 'Diplomático Reserva', noteBg: 'венецуелски', noteEn: 'Venezuelan' });
    await categoryForm(page).getByRole('button', { name: 'Добави категория' }).click();
    await expect(said(page)).toHaveText('Категорията е добавена.');
    const added = sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem').last();
    await expect(added).toContainText('Тъмен ром');
    await expect(added).toContainText('50 ml · 2 реда · #rum');
    await expect(categoryForm(page), 'the form is back to a new category').toHaveAccessibleName('Нова категория');

    await H.openPage(page, MENU.en.path, { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    const chip = catbar({ page, lang: 'en' }).getByRole('link').last();
    await expect(chip).toHaveText('Dark rums');
    await chip.click();
    const rum = page.locator('#rum');
    await expect(rum).toHaveJSProperty('open', true);
    await expect(rowOf({ section: rum, name: 'Havana Club 7' })).toContainText('€6');
    await expect(rowOf({ section: rum, name: 'Diplomático Reserva' })).toContainText('—');
    await expect(rowOf({ section: rum, name: 'Diplomático Reserva' })).toContainText('Venezuelan');
  });

  test('the items of a category are renamed, added, moved and removed in its form, and saved with it', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    await categoryRow({ page, section: 'Спиртни напитки', name: 'Джин' }).getByRole('button', { name: 'Промени' }).click();
    const form = categoryForm(page);
    await expect(form).toHaveAccessibleName('Промяна на категория');
    await expect(own(page).getByLabel('Име на английски')).toHaveValue('Gin');
    await expect(own(page).getByLabel('Мярка на български')).toHaveValue('50 ml');
    const items = form.getByRole('list', { name: 'Редове' }).getByRole('listitem');
    await expect(items).toHaveText([/^1\. Bickens/, /^2\. Rocu/]);
    await expect(itemGroup({ page, name: 'Rocu' }).getByLabel('Цена, €')).toHaveValue('8');

    // Rocu first; the keyboard stays on its arrows (at the top, the one down)
    await itemGroup({ page, name: 'Rocu' }).getByRole('button', { name: 'По-нагоре: „Rocu“' }).click();
    await expect(items).toHaveText([/^1\. Rocu/, /^2\. Bickens/]);
    await expect(itemGroup({ page, name: 'Rocu' }).getByRole('button', { name: 'По-надолу: „Rocu“' })).toBeFocused();
    // Bickens renamed, and its group named as it is typed
    await itemGroup({ page, name: 'Bickens' }).getByLabel('Име на български').fill('Bickens Dry');
    await itemGroup({ page, name: 'Bickens Dry' }).getByLabel('Име на английски').fill('Bickens Dry');
    await itemGroup({ page, name: 'Bickens Dry' }).getByLabel('Цена, €').fill('5,50');
    await addItem({ page, bg: 'Hendrick’s', en: 'Hendrick’s', noteBg: 'с краставица', noteEn: 'with cucumber', price: '9' });
    await itemGroup({ page, name: 'Rocu' }).getByRole('button', { name: 'Премахни' }).click();
    await expect(items).toHaveText([/^1\. Bickens Dry/, /^2\. Hendrick’s/]);
    await form.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said(page)).toHaveText('Промените са запазени.');
    await expect(categoryRow({ page, section: 'Спиртни напитки', name: 'Джин' })).toContainText('50 ml · 2 реда · #gin');

    await H.openPage(page, MENU.bg.path, { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    await page.locator('#gin > summary').click();
    await expect(page.locator('#gin > summary')).toContainText('50 ml · 2');
    await expect(page.locator('#gin')).toHaveText(/Bickens Dry\s+5,50 €\s+Hendrick’s\s+9 €\s+с краставица/, { useInnerText: true });
    await expect(page.locator('#gin').getByText('Rocu', { exact: true })).toHaveCount(0);
  });

  test('deleting a category asks first; «Откажи» keeps it, «Изтрий» takes it off the menu', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    const soft = categoryRow({ page, section: 'Спиртни напитки', name: 'Безалкохолни' });
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await soft.getByRole('button', { name: 'Изтрий' }).click();
    await expect(ask).toContainText('Да изтрия ли „Безалкохолни“ (3 реда)?');
    await expect(ask.getByRole('button', { name: 'Откажи' })).toBeFocused();
    await ask.getByRole('button', { name: 'Откажи' }).click();
    await expect(soft).toHaveCount(1);
    await soft.getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said(page)).toHaveText('Категорията е изтрита.');
    await expect(said(page)).toBeFocused();
    await expect(sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).toHaveCount(9);

    const menu = await publicMenu({ page, backend: privateBackend });
    expect(menu.accordions).not.toContain('soft');
    expect(menu.chips).not.toContain('Безалкохолни');
  });

  test('everything missing or wrong is marked next to its field in one go, and nothing is sent; a slug another category has is refused next to it', async ({ page, privateBackend }) => {
    const sent = [];
    page.on('request', req => { if (req.method() === 'POST') sent.push(req.url()); });
    await openCategories({ page, backend: privateBackend });
    await own(page).getByLabel('Име на английски').fill('Rakia');
    await own(page).getByLabel('Мярка на български').fill('50 ml');
    await addItem({ page, bg: 'Бургас 63', en: '', price: '4 лв' });
    await categoryForm(page).getByRole('button', { name: 'Добави категория' }).click();
    await expect(own(page).getByLabel('Име на български')).toHaveAccessibleDescription('Напиши името на български.');
    await expect(own(page).getByLabel('Име на български')).toBeFocused();
    await expect(own(page).getByLabel('Мярка на английски')).toHaveAccessibleDescription('Напиши мярката на двата езика, или остави и двете празни.');
    await expect(itemGroup({ page, name: 'Бургас 63' }).getByLabel('Име на английски')).toHaveAccessibleDescription('Напиши името на английски.');
    await expect(itemGroup({ page, name: 'Бургас 63' }).getByLabel('Цена, €')).toHaveAccessibleDescription('Напиши цена в евро, например 3 или 4,50, или остави празно, докато не е потвърдена.');
    expect(sent.filter(url => url.endsWith('/admin/categories')), 'categories sent').toEqual([]);

    await own(page).getByLabel('Име на български').fill('Ракия');
    await own(page).getByLabel('Мярка на английски').fill('50 ml');
    await itemGroup({ page, name: 'Бургас 63' }).getByLabel('Име на английски').fill('Burgas 63');
    await itemGroup({ page, name: 'Бургас 63' }).getByLabel('Цена, €').fill('4');
    await own(page).getByLabel('Адрес в менюто').fill('vodka');
    await categoryForm(page).getByRole('button', { name: 'Добави категория' }).click();
    await expect(own(page).getByLabel('Адрес в менюто')).toHaveAccessibleDescription(/Друга категория вече има този адрес\. Избери друг\.$/);
    await expect(own(page).getByLabel('Адрес в менюто')).toBeFocused();
    await expect(sectionList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).toHaveCount(10);
  });

  test('at 375 px: nothing runs off the side, every button is in reach, and the lists, a category in the form and its errors pass the axe scan', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    // one hidden item, so the shots' row names it with its «Покажи»
    await editCategories({ backend: privateBackend, changes: { shots: changeItems({ 'Adios': hide }) } });
    await openCategories({ page, backend: privateBackend });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'no sideways scroll').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    await categoryRow({ page, section: 'Шотове', name: 'Шотове' }).getByRole('button', { name: 'Промени' }).click();
    await expect(categoryForm(page).getByRole('list', { name: 'Редове' }).getByRole('listitem')).toHaveCount(21);
    await itemGroup({ page, name: 'B-52' }).getByLabel('Цена, €').fill('три');
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(itemGroup({ page, name: 'B-52' }).getByLabel('Цена, €')).toHaveAccessibleDescription(/^Напиши цена в евро/);
    expect(await fits(), 'no sideways scroll with the form full and its errors showing').toBe(true);
    for (const box of [own(page).getByLabel('Адрес в менюто'), itemGroup({ page, name: 'B-52' }).getByLabel('Цена, €'),
      itemGroup({ page, name: 'B-52' }).getByRole('button', { name: 'По-нагоре: „B-52“' }), itemGroup({ page, name: 'B-52' }).getByRole('button', { name: 'Премахни' }),
      categoryRow({ page, section: 'Спиртни напитки', name: 'Шотландско уиски' }).getByRole('button', { name: 'Изтрий' }),
      categoryRow({ page, section: 'Шотове', name: 'Шотове' }).getByRole('button', { name: 'Покажи „Adios“' })]) {
      const b = await box.boundingBox();
      expect(b.x, 'starts on screen').toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, 'ends on screen').toBeLessThanOrEqual(375);
      expect(b.height, 'tall enough to tap').toBeGreaterThanOrEqual(44);
    }
    await H.expectNoSeriousA11yViolations(page);
  });
});

const UNAVAILABLE = {
  bg: 'Тази част от менюто не е достъпна в момента. Маса запазваш на +359 899 666 633.',
  en: 'This part of the menu isn’t available right now. Book a table on +359 899 666 633.'
};

test.describe('when the categories can\'t be had', () => {
  for (const lang of ['bg', 'en']) {
    test(`${MENU[lang].name}: with the backend down, the shots and the spirits say so and give the reservation phone; the bar keeps its two chips`, async ({ page }) => {
      await H.openPage(page, MENU[lang].path, { backend: await closedBackendUrl() });
      for (const id of ['shots', 'spirits']) {
        const section = page.locator(`#${id}`);
        await expect(section.getByText(UNAVAILABLE[lang]), `#${id}`).toBeVisible();
        await expect(section.getByRole('link', { name: '+359 899 666 633' })).toHaveAttribute('href', 'tel:+359899666633');
      }
      await expect(page.locator('#shots').getByRole('heading')).toHaveCount(0);
      await expect(page.locator('#spirits details')).toHaveCount(0);
      await expect(catbar({ page, lang }).getByRole('link')).toHaveCount(2);
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test('while they are on their way, the two sections are busy and quiet: no rows, no note', async ({ page }) => {
    let answer;
    const held = new Promise(resolve => { answer = resolve; });
    await page.route(`${sharedBackendUrl()}/public/categories`, async route => { await held; await route.continue(); });
    await H.openPage(page, MENU.bg.path);
    for (const id of ['shots', 'spirits']) {
      await expect(page.locator(`#${id}`)).toHaveAttribute('aria-busy', 'true');
      await expect(page.locator(`#${id}`).getByText(UNAVAILABLE.bg)).toBeHidden();
    }
    await expect(page.locator('#shots').getByRole('heading')).toHaveCount(0);
    await expect(page.locator('#spirits details')).toHaveCount(0);
    answer();
    await H.waitUntilFilled(page);
    await expect(page.locator('#spirits details')).toHaveCount(10);
  });
});
