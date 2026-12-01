// #45 Classic cocktails: the cocktails every bar has, with no photo. On the menu they are a section of their own right
// after the signature cards, "Класически коктейли" / "Classic cocktails", with a chip in the category bar between the
// signature cocktails' and the shots'; each one a row like the spirits' rows: "Name · volume", its ingredients as the
// grey note, its price on the right. One base-spirit chip row covers both sections: the chips count both, a pick
// filters both, each section keeps its own heading, and a section the pick leaves with nothing hides until the pick
// changes. With no classics (the seed loads none) the menu is as it was. The home page shows signature cocktails only.
// And the admin panel's Cocktails section, where a cocktail is signature or classic, each kind in a list of its own.
//
// The pages read GET /public/cocktails. A test that needs other cocktails than the seed's either changes the shared
// backend's answer on its way to the page (as the backend would answer once the admin had added them), or, where the
// admin panel does the adding, runs against a backend of its own (the privateBackend fixture, tests/backend.js).
const path = require('node:path');
const { test, expect, sharedBackendUrl } = require('./backend');
const H = require('./helpers');

const REPO = path.resolve(__dirname, '..');

const T = {
  bg: {
    sig: '13 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.', classics: '3 коктейла от 8 до 10 €.',
    kicker: 'Класически коктейли', chip: 'Класически коктейли', sigChip: 'Авторски коктейли', shotsChip: 'Шотове',
    cats: 'Категории', filter: 'По основа', all: 'Всички', index: 'Всички 13 авторски', story: 'История', carousel: 'Авторски коктейли',
    euros: cents => `${cents / 100} €`
  },
  en: {
    sig: '13 cocktails, €6 to €12. Pick by the spirit you drink.', classics: '3 cocktails, €8 to €10.',
    kicker: 'Classic cocktails', chip: 'Classic cocktails', sigChip: 'Signature cocktails', shotsChip: 'Shots',
    cats: 'Categories', filter: 'By base spirit', all: 'All', index: 'All 13 of our own', story: 'Our story', carousel: 'Signature cocktails',
    euros: cents => `€${cents / 100}`
  }
};

/** A classic cocktail as GET /public/cocktails gives one: no photo, slogan, description or accent colour. */
const classic = ({ slug, name, ingredients, baseSpirit, volumeMl, price }) => ({
  slug, name, signature: false, slogan: null, description: null, ingredients, baseSpirit, volumeMl, price,
  accentColour: null, featured: false, photo: null
});
// three classics, in the bar's order for them: on gin, rum and tequila, from 8 to 10 €
const CLASSICS = [
  classic({ slug: 'negroni', name: 'Negroni', ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' }, baseSpirit: 'gin', volumeMl: 120, price: 900 }),
  classic({ slug: 'daiquiri', name: 'Daiquiri', ingredients: { bg: 'ром, лайм, захар', en: 'rum, lime, sugar' }, baseSpirit: 'rum', volumeMl: 150, price: 800 }),
  classic({ slug: 'margarita', name: 'Margarita', ingredients: { bg: 'текила, Куантро, лайм', en: 'tequila, Cointreau, lime' }, baseSpirit: 'tequila', volumeMl: 150, price: 1000 })
];

/**
 * The page gets the shared backend's cocktails changed by `change` (the list in, the list the page gets out), as the
 * backend would answer once the admin had changed them so.
 */
const cocktailsChangedTo = ({ page, change }) => page.route(`${sharedBackendUrl()}/public/cocktails`, async route => {
  const res = await route.fetch();
  await route.fulfill({ response: res, json: change(await res.json()) });
});
/** The seed's thirteen and the three classics, after them, as the backend lists them. */
const withClassics = all => [...all, ...CLASSICS];

const catbar = ({ page, lang }) => page.getByRole('navigation', { name: T[lang].cats });
const filter = ({ page, lang }) => page.getByRole('group', { name: T[lang].filter });
const chip = ({ page, lang, label }) => filter({ page, lang }).getByRole('button', { name: new RegExp(`^${label} \\d+$`) });
/** The classics section, by its heading (its count and prices). */
const classicsSection = ({ page, name }) => page.getByRole('region', { name });
/** The rows a section shows: each row's name ("Negroni · 120 ml"), as a guest reads it. */
const rowNames = section => section.getByText(/ · \d+ ml$/).filter({ visible: true });
/** A row of the menu: its name and what stands beside it (the price, then the note), as a guest reads it. */
const rowOf = ({ section, name }) => section.getByText(name, { exact: true }).locator('xpath=..');
/** The signature cards' names, as shown (a card the filter hides is not). */
const cardNames = ({ page, lang }) => page.getByRole('region', { name: T[lang].sig }).getByRole('heading', { level: 3 });

test.describe('the menu with classic cocktails', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');

    test(`${menu.name}: the classics are rows after the signature cards, each "Name · volume" with its ingredients and price; the heading counts them and gives their prices`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const section = classicsSection({ page, name: T[lang].classics });
      await expect(section).toBeVisible();
      await expect(section.getByText(T[lang].kicker, { exact: true })).toBeVisible();
      await expect(section.getByRole('heading', { level: 2 })).toHaveText(T[lang].classics);
      await expect(rowNames(section)).toHaveText(['Negroni · 120 ml', 'Daiquiri · 150 ml', 'Margarita · 150 ml']);
      for (const c of CLASSICS) {
        const row = rowOf({ section, name: `${c.name} · ${c.volumeMl} ml` });
        await expect(row).toContainText(T[lang].euros(c.price));
        await expect(row).toContainText(c.ingredients[lang]);
      }
      // the signature section keeps its own heading: its thirteen, its prices
      await expect(page.getByRole('region', { name: T[lang].sig }).getByRole('article')).toHaveCount(13);
      // in the page's order: the signature cards, the classics, then the shots
      const order = await page.evaluate(() => ['cocktails', 'classics', 'shots'].map(id => document.getElementById(id).getBoundingClientRect().top));
      expect(order, 'cocktails, classics, shots, top to bottom').toEqual([...order].sort((a, b) => a - b));
      // no photo, no card: a row has neither picture nor stand-in
      await expect(section.getByRole('img')).toHaveCount(0);
      await expect(section.getByRole('article')).toHaveCount(0);
      await H.expectNoSeriousA11yViolations(page);
    });

    test(`${menu.name}: a classic row looks like a spirits row: the name, the grey note, the price on the right`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      // the parts of a row as drawn: name, price and note, each its font, weight, size and colour; and where the price
      // and the note stand against the name
      const drawn = row => row.evaluate(r => {
        const [name, price, note] = [...r.children];
        const look = el => { const s = getComputedStyle(el); return [s.fontFamily, s.fontWeight, s.fontSize, s.color]; };
        const box = el => el.getBoundingClientRect();
        return {
          name: look(name), price: look(price), note: look(note),
          // (|| 0: a sub-pixel left of the edge rounds to -0, which is 0 here)
          priceRight: Math.round(box(r).right - box(price).right) || 0, noteUnder: box(note).top >= box(name).bottom - 1,
          rule: getComputedStyle(r).borderBottomStyle
        };
      });
      // the soft drinks' Red Bull, "Red Bull · 250 ml" with its note, the issue's model of a row; each the last of its list
      await page.locator('#soft').getByText({ bg: 'Безалкохолни', en: 'Soft drinks' }[lang], { exact: true }).click();
      const spiritRow = rowOf({ section: page.locator('#soft'), name: 'Red Bull · 250 ml' });
      await expect(spiritRow).toBeVisible();
      const classicRow = rowOf({ section: classicsSection({ page, name: T[lang].classics }), name: 'Margarita · 150 ml' });
      const [mine, theirs] = await Promise.all([drawn(classicRow), drawn(spiritRow)]);
      expect(mine).toEqual(theirs);
    });

    test(`${menu.name}: the category bar has the classics' chip between the signature cocktails' and the shots', and it leads to them`, async ({ page }) => {
      await page.setViewportSize(H.VIEWPORTS.phone);
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const links = catbar({ page, lang }).getByRole('link');
      await expect(links.nth(0)).toHaveText(T[lang].sigChip);
      await expect(links.nth(1)).toHaveText(T[lang].chip);
      await expect(links.nth(2)).toHaveText(T[lang].shotsChip);
      await links.nth(1).click();
      await expect(page).toHaveURL(/#classics$/);
      const heading = classicsSection({ page, name: T[lang].classics }).getByRole('heading', { level: 2 });
      await expect(heading).toBeInViewport();
      const bar = await catbar({ page, lang }).boundingBox();
      await expect.poll(async () => (await heading.boundingBox()).y, 'the heading below both bars').toBeGreaterThanOrEqual(bar.y + bar.height - 0.5);
      await expect(links.nth(1)).toHaveAttribute('aria-current', 'true');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll').toBe(true);
    });

    test(`${menu.name}: the chips count both kinds; a pick filters both sections, and a section it leaves with nothing hides until the pick changes`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const L = { bg: ['Всички 16', 'Водка 3', 'Уиски 2', 'Ром 3', 'Текила 3', 'Джин 3', 'Коняк 1', 'Соджу 1'], en: ['All 16', 'Vodka 3', 'Whiskey 2', 'Rum 3', 'Tequila 3', 'Gin 3', 'Cognac 1', 'Soju 1'] }[lang];
      await expect(filter({ page, lang }).getByRole('button')).toHaveText(L);
      const section = classicsSection({ page, name: T[lang].classics });

      // gin: two signature cards, one classic row; each heading as it was
      await chip({ page, lang, label: { bg: 'Джин', en: 'Gin' }[lang] }).click();
      await expect(cardNames({ page, lang })).toHaveText(['Eden Garden', 'French 69']);
      await expect(rowNames(section)).toHaveText(['Negroni · 120 ml']);
      await expect(section.getByRole('heading', { level: 2 })).toHaveText(T[lang].classics);
      await expect(page.getByRole('heading', { name: T[lang].sig })).toBeVisible();

      // vodka: no classic is on vodka, so the classics section hides, and its chip in the category bar with it
      await chip({ page, lang, label: { bg: 'Водка', en: 'Vodka' }[lang] }).click();
      await expect(cardNames({ page, lang })).toHaveText(['Tarator', 'Mucho Bien', 'Cherry Lady']);
      await expect(page.locator('#classics')).toBeHidden();
      await expect(catbar({ page, lang }).getByRole('link', { name: T[lang].chip })).toHaveCount(0);

      // all again: everything is back
      await chip({ page, lang, label: T[lang].all }).click();
      await expect(cardNames({ page, lang })).toHaveCount(13);
      await expect(rowNames(section)).toHaveCount(3);
      await expect(catbar({ page, lang }).getByRole('link', { name: T[lang].chip })).toBeVisible();
    });

    test(`${menu.name}: a pick no signature cocktail is on hides their heading and cards; the chips stay, over the classics`, async ({ page }) => {
      // Soju Spritz is gone, and a classic on soju is there
      const sojuSour = classic({ slug: 'soju-sour', name: 'Soju Sour', ingredients: { bg: 'соджу, лимон', en: 'soju, lemon' }, baseSpirit: 'soju', volumeMl: 200, price: 800 });
      await cocktailsChangedTo({ page, change: all => [...all.filter(c => c.slug !== 'soju'), ...CLASSICS, sojuSour] });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const sigHeading = { bg: '12 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.', en: '12 cocktails, €6 to €12. Pick by the spirit you drink.' }[lang];
      const classicsHeading = { bg: '4 коктейла от 8 до 10 €.', en: '4 cocktails, €8 to €10.' }[lang];
      await chip({ page, lang, label: { bg: 'Соджу', en: 'Soju' }[lang] }).click();
      await expect(page.getByRole('heading', { name: sigHeading })).toBeHidden();
      await expect(page.locator('#cocktails').getByText(T[lang].sigChip, { exact: true }), 'the section\'s kicker').toBeHidden();
      await expect(page.locator('#cocktails').getByRole('article')).toHaveCount(0);
      await expect(filter({ page, lang })).toBeVisible();
      await expect(rowNames(classicsSection({ page, name: classicsHeading }))).toHaveText(['Soju Sour · 200 ml']);
      await chip({ page, lang, label: T[lang].all }).click();
      await expect(page.getByRole('heading', { name: sigHeading })).toBeVisible();
      await expect(page.locator('#cocktails').getByRole('article')).toHaveCount(12);
    });

    test(`${menu.name}: a link to a signature card hidden by the pick brings back all, both sections`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await chip({ page, lang, label: { bg: 'Ром', en: 'Rum' }[lang] }).click();
      await expect(rowNames(classicsSection({ page, name: T[lang].classics }))).toHaveText(['Daiquiri · 150 ml']);
      await page.evaluate(() => { location.hash = 'tarator'; });
      await expect(page.locator('#tarator')).toBeVisible();
      await expect(rowNames(classicsSection({ page, name: T[lang].classics }))).toHaveCount(3);
    });

    test(`${menu.name}: with the classics on screen, the menu passes the axe scan`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const section = classicsSection({ page, name: T[lang].classics });
      await section.scrollIntoViewIfNeeded();
      await expect(rowNames(section)).toHaveCount(3);
      await H.expectNoSeriousA11yViolations(page);
    });
  }
});

test.describe('the menu with no classic cocktails, as the seed leaves it', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');

    test(`${menu.name}: no classics section and no chip; the section in the HTML takes no room, so the page is as it was`, async ({ page }) => {
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      await expect(page.locator('#classics')).toBeHidden();
      await expect(catbar({ page, lang }).getByRole('link', { name: T[lang].chip })).toHaveCount(0);
      await expect(catbar({ page, lang }).getByRole('link').first()).toHaveText(T[lang].sigChip);
      await expect(catbar({ page, lang }).getByRole('link').nth(1)).toHaveText(T[lang].shotsChip);
      await expect(filter({ page, lang }).getByRole('button')).toHaveText({
        bg: ['Всички 13', 'Водка 3', 'Уиски 2', 'Ром 2', 'Текила 2', 'Джин 2', 'Коняк 1', 'Соджу 1'],
        en: ['All 13', 'Vodka 3', 'Whiskey 2', 'Rum 2', 'Tequila 2', 'Gin 2', 'Cognac 1', 'Soju 1']
      }[lang]);
      // where everything stands, with the classics section and its chip there (hidden), and with them gone from the page
      const layout = () => page.evaluate(label => {
        const top = el => Math.round(el.getBoundingClientRect().top + scrollY);
        const chips = [...document.querySelector(`nav[aria-label="${label}"]`).querySelectorAll('a')];
        return { shots: top(document.getElementById('shots')), height: document.documentElement.scrollHeight,
          chips: chips.filter(a => a.getClientRects().length).map(a => [a.textContent, Math.round(a.getBoundingClientRect().left)]) };
      }, T[lang].cats);
      const withSection = await layout();
      await page.evaluate(() => { document.getElementById('classics').remove(); document.querySelector('a[href="#classics"]').remove(); });
      expect(await layout()).toEqual(withSection);
    });
  }
});

test.describe('the home page', () => {
  for (const lang of ['bg', 'en']) {
    const home = H.page(lang, 'home');

    test(`${home.name}: shows the signature cocktails only: the carousel, the index and the story's count leave the classics out`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withClassics });
      await H.openPage(page, home.path);
      await H.waitUntilFilled(page);
      const index = page.getByRole('region', { name: T[lang].index });
      await expect(index.getByRole('listitem')).toHaveCount(13);
      await expect(index).not.toContainText('Negroni');
      await expect(page.getByRole('region', { name: T[lang].carousel }).getByRole('group')).toHaveAccessibleName(`1 ${{ bg: 'от', en: 'of' }[lang]} 13`);
      await expect(page.getByRole('region', { name: T[lang].story })).toContainText({ bg: '13 авторски коктейла', en: '13 cocktails of our own' }[lang]);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The admin panel's Cocktails section. Every test changes content, so each runs against a backend of its own.

const ADMIN = '/admin/';
/** A photo to upload: the site's own hero glass, a WebP of 560 × 566 on black. */
const PHOTO = path.join(REPO, 'assets', 'img', 'cocktails', 'blue.webp');
// the seed's thirteen, in the bar's order
const SEED_ORDER = ['Tarator', 'Machree', 'Mucho Bien', 'Blue’s’our', 'Tropilita', 'Better Taste', 'Soju Spritz', 'Eden Garden', 'Spraoi',
  'French 69', 'Kiss Me', 'Cherry Lady', 'Fridge Cigarette'];

const section = page => page.getByRole('region', { name: 'Коктейли' });
const form = page => section(page).getByRole('form', { name: /коктейл/ });
const signatureList = page => section(page).getByRole('list', { name: /^Авторски/ });
const classicList = page => section(page).getByRole('list', { name: /^Класически/ });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });
const kind = ({ page, name }) => form(page).getByRole('radio', { name, exact: true });

/** Sign in to the panel on `backend`'s data and open its Cocktails section. */
async function openCocktails({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Коктейли', exact: true }).click();
  await expect(signatureList(page).getByRole('listitem')).not.toHaveCount(0);
}

/** Open the cocktail called `name` in the form, to change it. */
async function edit({ page, name }) {
  await section(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) }).getByRole('button', { name: 'Промени' }).click();
  await expect(form(page)).toHaveAccessibleName('Промяна на коктейл');
}

/** Every cocktail, as the backend has it for the admin: the signature ones, then the classic ones, each in its order. */
const stored = backend => backend.callAsAdmin({ path: '/admin/cocktails' });
const storedOne = async ({ backend, slug }) => (await stored(backend)).find(c => c.slug === slug);
/** Each cocktail of a kind, its position and name, as the backend has them, in their order. */
const storedOrder = async ({ backend, signature }) => (await stored(backend)).filter(c => c.signature === signature).map(c => [c.position, c.name]);
const placed = names => names.map((name, i) => [i + 1, name]);
/** Adds a classic cocktail as the admin panel does, through the admin API. */
const addClassic = ({ backend, cocktail, position }) => {
  const { photo, ...details } = cocktail;
  return backend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: { ...details, hidden: false, position } });
};

// what only a signature cocktail needs, by its field's label: the classic form leaves them out
const SIGNATURE_ONLY = ['Слоган на български', 'Слоган на английски', 'Описание на български', 'Описание на английски', 'Цвят', 'В началната страница'];
const BOTH_KINDS = ['Име', 'Адрес в менюто', 'Съставки на български', 'Съставки на английски', 'Основа', 'Обем, ml', 'Цена, €', 'Място в реда', 'Скрит от сайта'];

test.describe('the admin panel: Cocktails, signature and classic', () => {
  test('an admin adds a classic cocktail with no photo; it is a row of the classics on the menu, in both languages, and the chips count it', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    const f = form(page);
    await expect(kind({ page, name: 'Авторски' }), 'a new one is signature to begin with').toBeChecked();
    await kind({ page, name: 'Класически' }).check();
    // the form asks only what a classic needs
    for (const label of SIGNATURE_ONLY) await expect(f.getByLabel(label, { exact: true }), label).toBeHidden();
    await expect(f.getByLabel('Снимка', { exact: true })).toBeHidden();
    for (const label of BOTH_KINDS) await expect(f.getByLabel(label, { exact: true }), label).toBeVisible();
    await H.expectNoSeriousA11yViolations(page);

    await f.getByLabel('Име').fill('Negroni');
    await expect(f.getByLabel('Адрес в менюто'), 'filled in from the name').toHaveValue('negroni');
    await f.getByLabel('Съставки на български').fill('джин, Кампари, червен вермут');
    await f.getByLabel('Съставки на английски').fill('gin, Campari, red vermouth');
    await f.getByLabel('Основа').selectOption({ label: 'Джин' });
    await f.getByLabel('Обем, ml').fill('120');
    await f.getByLabel('Цена, €').fill('9');
    await f.getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(said({ page, text: 'Коктейлът е добавен.' })).toBeVisible();

    await expect(classicList(page).getByRole('listitem')).toHaveCount(1);
    await expect(classicList(page).getByRole('listitem')).toContainText('Negroni');
    await expect(signatureList(page).getByRole('listitem')).toHaveCount(13);
    expect(await storedOne({ backend: privateBackend, slug: 'negroni' })).toMatchObject({
      name: 'Negroni', signature: false, slogan: null, description: null, accentColour: null, baseSpirit: 'gin', volumeMl: 120, price: 900,
      featured: false, hidden: false, position: 1, photo: null
    });

    for (const [lang, heading, chips, price] of [
      ['bg', '1 коктейл за 9 €.', ['Всички 14', 'Водка 3', 'Уиски 2', 'Ром 2', 'Текила 2', 'Джин 3', 'Коняк 1', 'Соджу 1'], '9 €'],
      ['en', '1 cocktail, €9.', ['All 14', 'Vodka 3', 'Whiskey 2', 'Rum 2', 'Tequila 2', 'Gin 3', 'Cognac 1', 'Soju 1'], '€9']
    ]) {
      await H.openPage(page, H.page(lang, 'menu').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const classics = classicsSection({ page, name: heading });
      await expect(rowNames(classics)).toHaveText(['Negroni · 120 ml']);
      await expect(rowOf({ section: classics, name: 'Negroni · 120 ml' })).toContainText(price);
      await expect(filter({ page, lang }).getByRole('button')).toHaveText(chips);
      await chip({ page, lang, label: { bg: 'Джин', en: 'Gin' }[lang] }).click();
      await expect(rowNames(classics)).toHaveText(['Negroni · 120 ml']);
      await expect(cardNames({ page, lang })).toHaveText(['Eden Garden', 'French 69']);
    }
  });

  test('a new signature cocktail can\'t be saved without a photo: the panel says so under the photo, and adds nothing; a signature cocktail\'s photo is never removed', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    const f = form(page);
    await f.getByLabel('Име').fill('Negroni Bianco');
    await f.getByLabel('Слоган на български').fill('Горчиво, но бяло.');
    await f.getByLabel('Слоган на английски').fill('Bitter, but white.');
    await f.getByLabel('Описание на български').fill('джин, бял вермут, сузе');
    await f.getByLabel('Описание на английски').fill('gin, white vermouth, Suze');
    await f.getByLabel('Съставки на български').fill('джин, бял вермут, сузе');
    await f.getByLabel('Съставки на английски').fill('gin, white vermouth, Suze');
    await f.getByLabel('Обем, ml').fill('150');
    await f.getByLabel('Цена, €').fill('9,50');
    await f.getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(f.getByLabel('Снимка', { exact: true })).toHaveAccessibleDescription(/Избери снимка: JPEG, PNG или WebP, до 10 MB\.$/);
    await expect(f.getByLabel('Снимка', { exact: true })).toBeFocused();
    expect(await stored(privateBackend), 'nothing added').toHaveLength(13);

    // its photo can be replaced, never removed: the form offers no way to remove it
    await edit({ page, name: 'Tarator' });
    await expect(f.getByLabel('Снимка', { exact: true })).toBeVisible();
    await expect(f.getByRole('button', { name: /снимката/i })).toHaveCount(0);
  });

  test('when the backend finds a signature cocktail without a photo, the panel says so under the photo', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Tarator' });
    // meanwhile, from another tab, Tarator is made classic, and its photo goes
    const { id, photo, ...tarator } = await storedOne({ backend: privateBackend, slug: 'tarator' });
    await privateBackend.callAsAdmin({
      method: 'PUT', path: `/admin/cocktails/${id}`,
      body: { ...tarator, signature: false, slogan: null, description: null, accentColour: null, featured: false }
    });
    // this tab still shows it signature, with the photo it had, so its own check lets the Save through: the backend's
    // 409 SIGNATURE_WITHOUT_PHOTO is what stops it
    const f = form(page);
    await f.getByLabel('Цена, €').fill('11');
    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(f.getByLabel('Снимка', { exact: true })).toHaveAccessibleDescription(/Избери снимка: JPEG, PNG или WebP, до 10 MB\.$/);
    await expect(f.getByLabel('Снимка', { exact: true })).toBeFocused();
    expect(await storedOne({ backend: privateBackend, slug: 'tarator' }), 'as the other tab left it').toMatchObject({ signature: false, photo: null, price: 1000 });
  });

  test('each list has its own order: the arrows and a place typed move a classic among the classics only', async ({ page, privateBackend }) => {
    await addClassic({ backend: privateBackend, cocktail: CLASSICS[0], position: 1 });
    await addClassic({ backend: privateBackend, cocktail: CLASSICS[1], position: 2 });
    await openCocktails({ page, backend: privateBackend });
    await expect(classicList(page).getByRole('listitem')).toHaveCount(2);
    // the first of each list can't go up, the last can't go down
    await expect(classicList(page).getByRole('listitem').first().getByRole('button', { name: /^По-нагоре/ })).toBeDisabled();
    await expect(signatureList(page).getByRole('listitem').first().getByRole('button', { name: /^По-нагоре/ })).toBeDisabled();
    await expect(signatureList(page).getByRole('listitem').last().getByRole('button', { name: /^По-надолу/ })).toBeDisabled();

    await classicList(page).getByRole('button', { name: 'По-нагоре: „Daiquiri“' }).click();
    await expect(said({ page, text: 'Редът е запазен.' })).toBeVisible();
    await expect(classicList(page).getByRole('listitem').first()).toContainText('Daiquiri');
    expect(await storedOrder({ backend: privateBackend, signature: false })).toEqual(placed(['Daiquiri', 'Negroni']));

    // a new classic, first among the classics
    await kind({ page, name: 'Класически' }).check();
    await form(page).getByLabel('Име').fill('Margarita');
    await form(page).getByLabel('Съставки на български').fill('текила, Куантро, лайм');
    await form(page).getByLabel('Съставки на английски').fill('tequila, Cointreau, lime');
    await form(page).getByLabel('Основа').selectOption({ label: 'Текила' });
    await form(page).getByLabel('Обем, ml').fill('150');
    await form(page).getByLabel('Цена, €').fill('10');
    await form(page).getByLabel('Място в реда').fill('1');
    await form(page).getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(said({ page, text: 'Коктейлът е добавен.' })).toBeVisible();
    await expect(classicList(page).getByRole('listitem').first()).toContainText('Margarita');
    expect(await storedOrder({ backend: privateBackend, signature: false })).toEqual(placed(['Margarita', 'Daiquiri', 'Negroni']));
    // the signature cocktails stand as they did
    expect(await storedOrder({ backend: privateBackend, signature: true })).toEqual(placed(SEED_ORDER));

    await H.openPage(page, '/en/mainmenu/index.html', { backend: privateBackend.url });
    await expect(rowNames(classicsSection({ page, name: '3 cocktails, €8 to €10.' }))).toHaveText(['Margarita · 150 ml', 'Daiquiri · 150 ml', 'Negroni · 120 ml']);
  });

  test('a classic made signature needs a photo first; with it, one Save makes it a card on the menu, last of the signature ones', async ({ page, privateBackend }) => {
    await addClassic({ backend: privateBackend, cocktail: CLASSICS[0], position: 1 });
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Negroni' });
    const f = form(page);
    await expect(kind({ page, name: 'Класически' })).toBeChecked();
    await expect(f.getByLabel('Слоган на български')).toBeHidden();
    await kind({ page, name: 'Авторски' }).check();
    for (const label of SIGNATURE_ONLY) await expect(f.getByLabel(label, { exact: true }), label).toBeVisible();
    await expect(f.getByLabel('Място в реда'), 'last among the signature ones').toHaveValue('');
    await f.getByLabel('Слоган на български').fill('Горчиво и червено.');
    await f.getByLabel('Слоган на английски').fill('Bitter and red.');
    await f.getByLabel('Описание на български').fill('джин, Кампари, червен вермут');
    await f.getByLabel('Описание на английски').fill('gin, Campari, red vermouth');
    await f.getByLabel('Цвят').selectOption({ label: 'Червен' });
    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(f.getByLabel('Снимка', { exact: true })).toHaveAccessibleDescription(/Избери снимка: JPEG, PNG или WebP, до 10 MB\.$/);
    expect(await storedOne({ backend: privateBackend, slug: 'negroni' }), 'still a classic').toMatchObject({ signature: false, photo: null });

    await f.getByLabel('Снимка', { exact: true }).setInputFiles(PHOTO);
    await f.getByLabel('Описание на снимката на български').fill('Negroni: джин, Кампари, червен вермут');
    await f.getByLabel('Описание на снимката на английски').fill('Negroni: gin, Campari, red vermouth');
    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    expect(await storedOne({ backend: privateBackend, slug: 'negroni' })).toMatchObject({
      signature: true, accentColour: 'berry', position: 14, photo: { width: 560, height: 566, alt: { en: 'Negroni: gin, Campari, red vermouth' } }
    });
    await expect(signatureList(page).getByRole('listitem').last()).toContainText('Negroni');
    await expect(classicList(page).getByRole('listitem')).toHaveCount(0);
    await expect(section(page).getByText('Още няма.', { exact: true })).toBeVisible();

    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    await expect(page.locator('#negroni').getByRole('img')).toHaveAccessibleName('Negroni: джин, Кампари, червен вермут');
    await expect(page.locator('#classics')).toBeHidden();
  });

  test('a signature cocktail made classic: the panel asks first, as its photo goes; then it is a row of the classics, and off the carousel', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Tarator' });
    await kind({ page, name: 'Класически' }).check();
    await expect(form(page).getByLabel('Снимка', { exact: true })).toBeHidden();
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await expect(ask).toContainText('Да изтрия ли снимката на „Tarator“?');
    await ask.getByRole('button', { name: 'Откажи' }).click();
    expect(await storedOne({ backend: privateBackend, slug: 'tarator' }), 'as it was').toMatchObject({ signature: true, featured: true });

    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await page.getByRole('dialog', { name: 'Изтриване' }).getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    expect(await storedOne({ backend: privateBackend, slug: 'tarator' })).toMatchObject({
      signature: false, featured: false, slogan: null, description: null, accentColour: null, photo: null, position: 1
    });
    await expect(classicList(page).getByRole('listitem')).toContainText('Tarator');
    await expect(signatureList(page).getByRole('listitem')).toHaveCount(12);

    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    await expect(rowNames(classicsSection({ page, name: '1 коктейл за 10 €.' }))).toHaveText(['Tarator · 280 ml']);
    await expect(page.getByRole('region', { name: '12 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.' }).getByRole('heading', { name: 'Tarator' })).toHaveCount(0);
    await H.openPage(page, '/index.html', { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    await expect(page.getByRole('region', { name: 'Авторски коктейли' }).getByRole('group')).toHaveAccessibleName('1 от 12');
  });
});
