// #58 The base spirits are a list the Admin keeps. On the menu, the filter's chips are made from it: «Всички» / «All»,
// then one for each base spirit a cocktail is on, in the Admin's order, named in the page's language, each with its
// count. A cocktail on a base that isn't on the list shows under «Всички» only; without the list, there's no filter and
// every cocktail shows. In the admin panel, the bases sit at the top of the Cocktails section: an Admin adds, renames,
// moves and deletes them there, and the cocktail form offers them. A base a cocktail is on, hidden or not, can't be
// deleted: the panel says which cocktails are on it. A cocktail on a base the panel doesn't have says «—» for it.
//
// The pages read GET /public/base-spirits beside GET /public/cocktails. A test that needs other answers than the seed's
// changes the shared backend's on their way to the page; where the admin panel does the changing, it runs against a
// backend of its own (the privateBackend fixture, tests/backend.js). Every backend starts with the seven bases the
// menu had before (#58).
const { test, expect, sharedBackendUrl } = require('./backend');
const H = require('./helpers');

const T = {
  bg: { filter: 'По основа', all: 'Всички', sig: '13 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.', sigNoFilter: '13 коктейла от 6 до 12 €.' },
  en: { filter: 'By base spirit', all: 'All', sig: '13 cocktails, €6 to €12. Pick by the spirit you drink.', sigNoFilter: '13 cocktails, €6 to €12.' }
};
// the seven every backend starts with, in their order, as GET /public/base-spirits gives them
const STARTING = [
  ['vodka', 'Водка', 'Vodka'], ['whiskey', 'Уиски', 'Whiskey'], ['rum', 'Ром', 'Rum'], ['tequila', 'Текила', 'Tequila'],
  ['gin', 'Джин', 'Gin'], ['cognac', 'Коняк', 'Cognac'], ['soju', 'Соджу', 'Soju']
].map(([id, bg, en]) => ({ id, name: { bg, en } }));
const MEZCAL = { id: 'mezcal', name: { bg: 'Мескал', en: 'Mezcal' } };
// the chips the seed's thirteen give, in the menu's order before #58: the same now that the bases come from the backend
const SEED_CHIPS = {
  bg: ['Всички 13', 'Водка 3', 'Уиски 2', 'Ром 2', 'Текила 2', 'Джин 2', 'Коняк 1', 'Соджу 1'],
  en: ['All 13', 'Vodka 3', 'Whiskey 2', 'Rum 2', 'Tequila 2', 'Gin 2', 'Cognac 1', 'Soju 1']
};

const filter = ({ page, lang }) => page.getByRole('group', { name: T[lang].filter });
const chips = ({ page, lang }) => filter({ page, lang }).getByRole('button');
const chip = ({ page, lang, label }) => filter({ page, lang }).getByRole('button', { name: new RegExp(`^${label} \\d+$`) });
/** The signature cards' names, as shown (a card the filter hides is not). */
const cardNames = ({ page, name }) => page.getByRole('region', { name, exact: true }).getByRole('heading', { level: 3 });

test.describe('the menu: the base spirits\' chips', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');

    test(`${menu.name}: the seed's chips are as they were, «${T[lang].all}» first`, async ({ page }) => {
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await expect(chips({ page, lang })).toHaveText(SEED_CHIPS[lang]);
      await expect(chip({ page, lang, label: T[lang].all })).toHaveAttribute('aria-pressed', 'true');
    });

    test(`${menu.name}: the chips follow the backend's list, in its order and the page's language; a base no cocktail is on has none`, async ({ page }) => {
      // the seven the other way round, and mezcal among them, which no cocktail is on
      await H.answerChangedTo({ page, path: '/public/base-spirits', change: () => [...STARTING.slice(4), MEZCAL, ...STARTING.slice(0, 4)].reverse() });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await expect(chips({ page, lang })).toHaveText({
        bg: ['Всички 13', 'Текила 2', 'Ром 2', 'Уиски 2', 'Водка 3', 'Соджу 1', 'Коняк 1', 'Джин 2'],
        en: ['All 13', 'Tequila 2', 'Rum 2', 'Whiskey 2', 'Vodka 3', 'Soju 1', 'Cognac 1', 'Gin 2']
      }[lang]);
      await chip({ page, lang, label: { bg: 'Коняк', en: 'Cognac' }[lang] }).click();
      await expect(cardNames({ page, name: T[lang].sig })).toHaveText(['Better Taste']);
    });

    test(`${menu.name}: a cocktail on a base spirit that isn't on the list shows under «${T[lang].all}» only`, async ({ page }) => {
      await H.answerChangedTo({ page, path: '/public/cocktails', change: all => all.map(c => (c.slug === 'tarator' ? { ...c, baseSpirit: 'mezcal' } : c)) });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await expect(chips({ page, lang })).toHaveText([`${T[lang].all} 13`, ...SEED_CHIPS[lang].slice(1).map(text => text.replace(/ 3$/, ' 2'))]);
      await chip({ page, lang, label: { bg: 'Водка', en: 'Vodka' }[lang] }).click();
      await expect(cardNames({ page, name: T[lang].sig })).toHaveText(['Mucho Bien', 'Cherry Lady']);
      await chip({ page, lang, label: T[lang].all }).click();
      await expect(cardNames({ page, name: T[lang].sig })).toHaveCount(13);
      await expect(cardNames({ page, name: T[lang].sig }).first()).toHaveText('Tarator');
    });

    test(`${menu.name}: when the base spirits can't be had, there is no filter, the heading says nothing of one, and every cocktail shows`, async ({ page }) => {
      await page.route(`${sharedBackendUrl()}/public/base-spirits`, route => route.fulfill({ status: 500, json: { code: 'INTERNAL' } }));
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await expect(filter({ page, lang })).toBeHidden();
      await expect(cardNames({ page, name: T[lang].sigNoFilter })).toHaveCount(13);
      for (const name of await cardNames({ page, name: T[lang].sigNoFilter }).all()) await expect(name).toBeVisible();
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The admin panel: the bases at the top of the Cocktails section. Every test changes content, so each runs against a
// backend of its own.

const section = page => page.getByRole('region', { name: 'Коктейли' });
const baseList = page => section(page).getByRole('list', { name: /^Основи/ });
const baseForm = page => section(page).getByRole('form', { name: /основа$/ });
const cocktailForm = page => section(page).getByRole('form', { name: /коктейл/ });
const cocktailList = page => section(page).getByRole('list', { name: /^Авторски/ });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });
/** The row of the base called `name` (its Bulgarian name), found by its «Промени», which names it. */
const baseRow = ({ page, name }) => baseList(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: `Промени „${name}“` }) });
/** Each row of the list starts with the base's names, Bulgarian then English. */
const rowsFor = names => names.map(([bg, en]) => new RegExp(`^${bg}\\s*${en}`));
const STARTING_ROWS = STARTING.map(({ name }) => [name.bg, name.en]);
const cocktailRow = ({ page, name }) => cocktailList(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
/** What the cocktail form's «Основа» offers, in its order. */
const offered = page => cocktailForm(page).getByLabel('Основа').locator('option').allTextContents();

/** Open the cocktail called `name` in the form, give it the base called `base`, and save it. */
async function putOnBase({ page, name, base }) {
  await cocktailRow({ page, name }).getByRole('button', { name: 'Промени' }).click();
  await expect(cocktailForm(page)).toHaveAccessibleName('Промяна на коктейл');
  await cocktailForm(page).getByLabel('Основа').selectOption({ label: base });
  await cocktailForm(page).getByRole('button', { name: 'Запази промените' }).click();
  await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
}

const storedBases = backend => backend.callAsAdmin({ path: '/admin/base-spirits' });
const storedCocktail = async ({ backend, slug }) => (await backend.callAsAdmin({ path: '/admin/cocktails' })).find(c => c.slug === slug);

test.describe('the admin panel: base spirits', () => {
  test('an Admin adds «Мескал / Mezcal» and puts a cocktail on it; the menu has its chip, in both languages, and it filters to that one', async ({ page, privateBackend }) => {
    await H.openCocktails({ page, backend: privateBackend, bases: 7 });
    await expect(baseList(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    expect(await offered(page)).toEqual(STARTING.map(({ name }) => name.bg));

    // nothing is sent without both names
    const f = baseForm(page);
    await expect(f).toHaveAccessibleName('Нова основа');
    await f.getByRole('button', { name: 'Добави основа' }).click();
    await expect(f.getByLabel('Име на български')).toHaveAccessibleDescription('Напиши името на български.');
    await expect(f.getByLabel('Име на английски')).toHaveAccessibleDescription('Напиши името на английски.');
    await expect(f.getByLabel('Име на български')).toBeFocused();

    await f.getByLabel('Име на български').fill('Мескал');
    await f.getByLabel('Име на английски').fill('Mezcal');
    await f.getByRole('button', { name: 'Добави основа' }).click();
    await expect(said({ page, text: 'Основата е добавена.' })).toBeVisible();
    await expect(baseList(page).getByRole('listitem')).toHaveText(rowsFor([...STARTING_ROWS, ['Мескал', 'Mezcal']]));
    await expect(baseRow({ page, name: 'Мескал' })).toContainText('Без коктейли: менюто не я показва.');
    expect((await storedBases(privateBackend)).at(-1)).toMatchObject({ name: MEZCAL.name, position: 8 });
    // the cocktail form offers it at once, last
    expect(await offered(page)).toEqual([...STARTING.map(({ name }) => name.bg), 'Мескал']);
    await H.expectNoSeriousA11yViolations(page);

    await putOnBase({ page, name: 'Fridge Cigarette', base: 'Мескал' });
    await expect(cocktailRow({ page, name: 'Fridge Cigarette' })).toContainText('Мескал · 180 ml · 6 €');
    await expect(baseRow({ page, name: 'Мескал' })).toContainText('1 коктейл');
    await expect(baseRow({ page, name: 'Текила' })).toContainText('1 коктейл');
    const id = (await storedBases(privateBackend)).at(-1).id;
    expect((await storedCocktail({ backend: privateBackend, slug: 'fridge' })).baseSpirit).toBe(id);

    for (const lang of ['bg', 'en']) {
      await H.openPage(page, H.page(lang, 'menu').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(chips({ page, lang })).toHaveText({
        bg: ['Всички 13', 'Водка 3', 'Уиски 2', 'Ром 2', 'Текила 1', 'Джин 2', 'Коняк 1', 'Соджу 1', 'Мескал 1'],
        en: ['All 13', 'Vodka 3', 'Whiskey 2', 'Rum 2', 'Tequila 1', 'Gin 2', 'Cognac 1', 'Soju 1', 'Mezcal 1']
      }[lang]);
      await chip({ page, lang, label: MEZCAL.name[lang] }).click();
      await expect(cardNames({ page, name: T[lang].sig })).toHaveText(['Fridge Cigarette']);
    }
  });

  test('a base renamed or moved: the panel\'s list and form follow at once, and the menu\'s chips on its next load', async ({ page, privateBackend }) => {
    await H.openCocktails({ page, backend: privateBackend, bases: 7 });

    await baseRow({ page, name: 'Ром' }).getByRole('button', { name: 'Промени' }).click();
    const f = baseForm(page);
    await expect(f).toHaveAccessibleName('Промяна на основа');
    await expect(f.getByLabel('Име на български')).toHaveValue('Ром');
    await expect(f.getByLabel('Име на английски')).toHaveValue('Rum');
    await expect(f.getByLabel('Име на български')).toBeFocused();
    await f.getByLabel('Име на български').fill('Тъмен ром');
    await f.getByLabel('Име на английски').fill('Dark rum');
    await f.getByRole('button', { name: 'Запази основата' }).click();
    await expect(said({ page, text: 'Основата е запазена.' })).toBeVisible();
    await expect(f).toHaveAccessibleName('Нова основа');
    await expect(cocktailRow({ page, name: 'Blue’s’our' })).toContainText('Тъмен ром · 280 ml');

    // gin one place up, before tequila
    await baseRow({ page, name: 'Джин' }).getByRole('button', { name: 'По-нагоре: „Джин“' }).click();
    await expect(said({ page, text: 'Подредбата на основите е запазена.' })).toBeVisible();
    await expect(baseRow({ page, name: 'Джин' }).getByRole('button', { name: 'По-нагоре: „Джин“' }), 'the keyboard goes on from the same arrow').toBeFocused();
    const order = [['Водка', 'Vodka'], ['Уиски', 'Whiskey'], ['Тъмен ром', 'Dark rum'], ['Джин', 'Gin'], ['Текила', 'Tequila'], ['Коняк', 'Cognac'], ['Соджу', 'Soju']];
    await expect(baseList(page).getByRole('listitem')).toHaveText(rowsFor(order));
    expect(await offered(page)).toEqual(order.map(([bg]) => bg));
    // the first can't go up, the last can't go down
    await expect(baseList(page).getByRole('listitem').first().getByRole('button', { name: /^По-нагоре/ })).toBeDisabled();
    await expect(baseList(page).getByRole('listitem').last().getByRole('button', { name: /^По-надолу/ })).toBeDisabled();
    expect((await storedBases(privateBackend)).map(b => [b.position, b.id])).toEqual(
      [[1, 'vodka'], [2, 'whiskey'], [3, 'rum'], [4, 'gin'], [5, 'tequila'], [6, 'cognac'], [7, 'soju']]);

    for (const lang of ['bg', 'en']) {
      await H.openPage(page, H.page(lang, 'menu').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(chips({ page, lang })).toHaveText({
        bg: ['Всички 13', 'Водка 3', 'Уиски 2', 'Тъмен ром 2', 'Джин 2', 'Текила 2', 'Коняк 1', 'Соджу 1'],
        en: ['All 13', 'Vodka 3', 'Whiskey 2', 'Dark rum 2', 'Gin 2', 'Tequila 2', 'Cognac 1', 'Soju 1']
      }[lang]);
    }
  });

  test('a base a cocktail is on, hidden or not, isn\'t deleted: the panel says which cocktails are on it; one no cocktail is on is', async ({ page, privateBackend }) => {
    // Better Taste, the one cocktail on cognac, hidden from the site; and mezcal, which no cocktail is on
    const { id, photo, ...better } = await storedCocktail({ backend: privateBackend, slug: 'better' });
    await privateBackend.callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${id}`, body: { ...better, hidden: true } });
    await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/base-spirits', body: { name: MEZCAL.name, position: 8 } });
    await H.openCocktails({ page, backend: privateBackend, bases: 8 });
    const ask = page.getByRole('dialog', { name: 'Изтриване' });

    await baseRow({ page, name: 'Коняк' }).getByRole('button', { name: 'Изтрий' }).click();
    await expect(ask).toContainText('Да изтрия ли основата „Коняк“?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Основата „Коняк“ не е изтрита: на нея е „Better Taste“. Сложи го на друга основа и опитай пак.' })).toBeVisible();

    await baseRow({ page, name: 'Уиски' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Основата „Уиски“ не е изтрита: на нея са „Machree“ и „Spraoi“. Сложи ги на друга основа и опитай пак.' })).toBeVisible();
    await expect(baseList(page).getByRole('listitem')).toHaveCount(8);

    await baseRow({ page, name: 'Мескал' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Основата е изтрита.' })).toBeVisible();
    await expect(baseList(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    expect(await offered(page)).toEqual(STARTING.map(({ name }) => name.bg));
    expect((await storedBases(privateBackend)).map(b => b.id)).toEqual(STARTING.map(b => b.id));

    // once Better Taste is on another base, cognac goes
    await putOnBase({ page, name: 'Better Taste', base: 'Водка' });
    await baseRow({ page, name: 'Коняк' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Основата е изтрита.' })).toBeVisible();
    await expect(baseList(page).getByRole('listitem')).toHaveCount(6);
    expect(await offered(page)).not.toContain('Коняк');
  });

  test('when the bases can\'t be had, the panel says so, a cocktail\'s row says «—» for its base (never an id), and «Опитай пак» loads them', async ({ page, privateBackend }) => {
    // the first read of the bases fails; the next goes through
    let failures = 1;
    await page.route(`${privateBackend.url}/admin/base-spirits`, route => (route.request().method() === 'GET' && failures-- > 0
      ? route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' } })
      : route.continue()));
    await H.openCocktails({ page, backend: privateBackend });
    await expect(section(page).getByRole('alert').filter({ hasText: 'Основите' })).toHaveText('Основите не се заредиха: сървърът отказа. Опитай пак след малко.');
    await expect(cocktailRow({ page, name: 'Fridge Cigarette' })).toContainText('— · 180 ml · 6 €');
    expect(await offered(page)).toEqual([]);

    await section(page).getByRole('button', { name: 'Опитай пак' }).click();
    await expect(baseList(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    await expect(cocktailRow({ page, name: 'Fridge Cigarette' })).toContainText('Текила · 180 ml · 6 €');
    expect(await offered(page)).toEqual(STARTING.map(({ name }) => name.bg));
    await expect(section(page).getByRole('button', { name: 'Опитай пак' })).toBeHidden();
  });
});
