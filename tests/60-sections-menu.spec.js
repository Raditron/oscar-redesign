// #63 The menu's Sections on the menu page (#60, slice 3). The Admin keeps the Sections (#61): each has a name, an
// optional description, a Look (List or Accordion) and a place in the Admin's order, and holds Categories. The menu page
// draws every Section from GET /public/categories, after the cocktails, in that order: its name as its heading (h2),
// its description under it, then its Categories by its Look. A List shows each Category open, under its name with its
// serving size as a line under that; with one Category to show, that name isn't said again and the serving size is a
// line under the description. An Accordion is a fold per Category, as the spirits always were. A Section with nothing to
// show isn't there, nor its chip. The category bar has one chip per List section and one per Category of an Accordion
// section. Each Section's id is its slug, so links such as #shots still land. Both languages.
//
// A test that changes the Sections or their Categories does it as the admin panel does, through the admin API, on a
// backend of its own (the privateBackend fixture, tests/backend.js).
const fs = require('fs');
const path = require('path');
const { test, expect, switchOn, idsOf, sharedBackendUrl } = require('./backend');
const H = require('./helpers');

const { catbar } = H;

const T = {
  bg: {
    shots: 'Шотове', sets: 'Сетове', spirits: 'Спиртни напитки', spiritsSaid: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.',
    pour: size => `По ${size}.`, sig: 'Авторски коктейли',
    spiritChips: ['Водка', 'Джин', 'Текила', 'Шотландско уиски', 'Ирландско уиски', 'Бърбън', 'Дижестив', 'Вино', 'Бира', 'Безалкохолни']
  },
  en: {
    shots: 'Shots', sets: 'Sets', spirits: 'Spirits', spiritsSaid: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.',
    pour: size => `${size} each.`, sig: 'Signature cocktails',
    spiritChips: ['Vodka', 'Gin', 'Tequila', 'Scotch whisky', 'Irish whiskey', 'Bourbon', 'Digestif', 'Wine', 'Beer', 'Soft drinks']
  }
};
const SPIRIT_IDS = ['vodka', 'gin', 'tequila', 'whisky', 'irish', 'bourbon', 'digestif', 'wine', 'beer', 'soft'];

/* ---- the menu page ---- */
/** A Section on the menu: its region, named by its heading. */
const sectionNamed = ({ page, name }) => page.getByRole('main').getByRole('region', { name, exact: true });
/** The page's background colour under `part`: a band's, or none. */
const background = part => part.evaluate(el => getComputedStyle(el).backgroundColor);
/** Where `part` starts down the page. */
const topOf = async part => (await part.boundingBox()).y;
/** The ids that are on the page more than once: none, ever. */
const idsTwice = page => page.evaluate(() => {
  const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
});
/** The menu's structured data: each section it names, as [its URL's #part, the names of the sections under it]. */
const menuData = async page => {
  const menu = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).find(data => data['@type'] === 'Menu');
  return [].concat(menu.hasMenuSection).map(section => [new URL(section.url).hash, [].concat(section.hasMenuSection || []).map(inside => inside.name)]);
};

/**
 * The menu page's own ids, and the starts of those it makes up, as the backend keeps them: it refuses them as a
 * Section's slug. Read from the backend's own list, so the page is checked against it.
 */
const RESERVED = (() => {
  const source = fs.readFileSync(path.join(__dirname, '../backend/src/domain/sections/reserved-page-ids.ts'), 'utf8');
  const listOf = name => [...source.match(new RegExp(`${name}: readonly string\\[\\] = \\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  return { ids: listOf('RESERVED_PAGE_IDS'), prefixes: listOf('RESERVED_PAGE_ID_PREFIXES') };
})();
/** The ids on the page that are neither the page's own (RESERVED) nor one of `fromData`. */
const strangeIds = ({ page, fromData }) => page.evaluate(({ ids, prefixes, fromData: known }) =>
  [...document.querySelectorAll('[id]')].map(el => el.id)
    .filter(id => !ids.includes(id) && !prefixes.some(prefix => id.startsWith(prefix)) && !known.includes(id)), { ...RESERVED, fromData });

/* ---- the admin API, as the admin panel calls it ---- */
const both = text => ({ bg: text, en: text });
/** A new item, as the admin panel sends one: no id yet, shown to guests. */
const newItem = ({ name, note = null, price }) => ({ id: null, name, note, price, hidden: false });
const hide = item => ({ ...item, hidden: true });
/** A Section added as the admin panel adds one ({ slug, name, description, look, position }): it, with its id. */
const addSection = ({ backend, section }) => backend.callAsAdmin({ method: 'POST', path: '/admin/sections', body: section });
const addCategory = ({ backend, category }) => backend.callAsAdmin({ method: 'POST', path: '/admin/categories', body: category });
/** Each Section or Category named by its slug in `changes` (at `path`), read from the admin list, changed by its function
 *  and saved whole, as the admin panel saves one. */
async function edit({ backend, path, changes }) {
  const all = await backend.callAsAdmin({ path });
  for (const [slug, change] of Object.entries(changes)) {
    const { id, ...details } = all.find(one => one.slug === slug);
    await backend.callAsAdmin({ method: 'PUT', path: `${path}/${id}`, body: change(details) });
  }
}
const editSections = ({ backend, changes }) => edit({ backend, path: '/admin/sections', changes });
const editCategories = ({ backend, changes }) => edit({ backend, path: '/admin/categories', changes });

test.describe('the starting three', () => {
  for (const lang of ['bg', 'en']) {
    const L = T[lang];
    test(`${H.page(lang, 'menu').name}: Shots and Sets as two lists, Spirits as folds, each under its name, the spirits' description under theirs; one chip for each list and one for each fold`, async ({ page }) => {
      await H.openPage(page, H.page(lang, 'menu').path);
      await H.waitUntilFilled(page);
      const shots = sectionNamed({ page, name: L.shots });
      const sets = sectionNamed({ page, name: L.sets });
      const spirits = sectionNamed({ page, name: L.spirits });

      // Shots: its name as its heading, and its one Category's pour as a line under it; the name isn't said twice
      await expect(shots).toHaveAttribute('id', 'shots');
      await expect(shots.getByRole('heading', { level: 2 })).toHaveText(L.shots);
      await expect(shots.getByText(L.pour('25 ml'), { exact: true })).toBeVisible();
      await expect(shots.getByText(L.shots, { exact: true }), 'the name, once').toHaveCount(1);
      await expect(shots.getByRole('heading', { level: 3 })).toHaveCount(0);
      await expect(shots.locator('.mrow')).toHaveCount(21);
      // Sets: a Section of its own now, its name its heading, no pour
      await expect(sets).toHaveAttribute('id', 'sets');
      await expect(sets.getByRole('heading')).toHaveText([L.sets]);
      await expect(sets.locator('.mrow')).toHaveCount(2);
      // Spirits: its name, its description under it, and a fold per Category, the first open
      await expect(spirits).toHaveAttribute('id', 'spirits');
      await expect(spirits.getByRole('heading', { level: 2 })).toHaveText(L.spirits);
      await expect(spirits.getByText(L.spiritsSaid, { exact: true })).toBeVisible();
      await expect(spirits.locator('details')).toHaveCount(10);
      expect(await spirits.locator('details').evaluateAll(folds => folds.map(d => d.id))).toEqual(SPIRIT_IDS);
      expect(await spirits.locator('details').evaluateAll(folds => folds.map(d => d.open))).toEqual(SPIRIT_IDS.map((_, i) => i === 0));

      // after the cocktails, in the Admin's order; the lists on the band, the folds not
      const cocktailsTop = await topOf(page.locator('#cocktails'));
      expect(cocktailsTop).toBeLessThan(await topOf(shots));
      expect(await topOf(shots)).toBeLessThan(await topOf(sets));
      expect(await topOf(sets)).toBeLessThan(await topOf(spirits));
      expect(await background(shots)).not.toBe('rgba(0, 0, 0, 0)');
      expect(await background(sets)).toBe(await background(shots));
      expect(await background(spirits)).toBe('rgba(0, 0, 0, 0)');

      // the category bar: the cocktails', then one for each list, then one for each fold
      await expect(catbar({ page, lang }).getByRole('link')).toHaveText([L.sig, L.shots, L.sets, ...L.spiritChips]);
      expect(await idsTwice(page), 'no id twice').toEqual([]);
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test('a link to a Section lands on its heading, and a link to a fold opens it: #shots, #sets, #spirits, #whisky', async ({ page }) => {
    await page.setViewportSize(H.VIEWPORTS.phone);
    for (const [hash, heading] of [['#shots', T.bg.shots], ['#sets', T.bg.sets], ['#spirits', T.bg.spirits]]) {
      const guest = await page.context().newPage();
      await H.openPage(guest, `${H.page('bg', 'menu').path}${hash}`);
      await H.waitUntilFilled(guest);
      await expect(guest.locator(hash).getByRole('heading', { level: 2, name: heading })).toBeInViewport();
      await guest.close();
    }
    await H.openPage(page, `${H.page('en', 'menu').path}#whisky`);
    await H.waitUntilFilled(page);
    await expect(page.locator('#whisky')).toHaveJSProperty('open', true);
    await expect(page.locator('#whisky > summary')).toBeInViewport();
  });
});

test.describe('the Sections the Admin keeps', () => {
  const NUTS = { bg: 'Ядки', en: 'Nuts' };
  const NUTS_SAID = { bg: 'Към питието, печени тук.', en: 'With your drink, roasted here.' };

  test('«Ядки», a List with one Category: its name once, as its heading, then its description, its pour and its rows; last, after Spirits, its chip too; "Nuts" in English. A Section with nothing to show isn’t there, nor its chip', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const nuts = await addSection({ backend, section: { slug: 'nuts', name: NUTS, description: NUTS_SAID, look: 'list', position: 4 } });
    await addCategory({
      backend,
      category: {
        slug: 'nuts', section: nuts.id, name: NUTS, servingSize: both('100 g'), position: 1,
        items: [newItem({ name: { bg: 'Бадеми', en: 'Almonds' }, note: { bg: 'солени', en: 'salted' }, price: 400 }), newItem({ name: { bg: 'Кашу', en: 'Cashews' }, price: 500 })]
      }
    });
    // nothing to show: a Section with no Category, and the Sets, whose one Category has every item hidden
    await addSection({ backend, section: { slug: 'desserts', name: { bg: 'Десерти', en: 'Desserts' }, description: null, look: 'list', position: 5 } });
    await editCategories({ backend, changes: { sets: category => ({ ...category, items: category.items.map(hide) }) } });

    for (const lang of ['bg', 'en']) {
      const L = T[lang];
      await H.openMenu({ page, backend, lang, now: H.OUTSIDE_HAPPY_HOUR });
      const section = sectionNamed({ page, name: NUTS[lang] });
      await expect(section).toHaveAttribute('id', 'nuts');
      await expect(section.getByRole('heading')).toHaveText([NUTS[lang]]);
      await expect(section.getByText(NUTS[lang], { exact: true }), 'the name, once').toHaveCount(1);
      const said = section.getByText(NUTS_SAID[lang], { exact: true });
      const pour = section.getByText(L.pour('100 g'), { exact: true });
      expect(await topOf(said), 'the description, then the pour').toBeLessThan(await topOf(pour));
      await expect(section.locator('.mrow')).toHaveText(lang === 'bg'
        ? [/^Бадеми\s*4 €\s*солени$/, /^Кашу\s*5 €$/]
        : [/^Almonds\s*€4\s*salted$/, /^Cashews\s*€5$/]);
      expect(await topOf(sectionNamed({ page, name: L.spirits }))).toBeLessThan(await topOf(section));
      expect(await background(section)).toBe(await background(sectionNamed({ page, name: L.shots })));

      // nothing of the two with nothing to show, nor of their chips
      await expect(sectionNamed({ page, name: { bg: 'Десерти', en: 'Desserts' }[lang] })).toHaveCount(0);
      await expect(sectionNamed({ page, name: L.sets })).toHaveCount(0);
      await expect(catbar({ page, lang }).getByRole('link')).toHaveText([L.sig, L.shots, ...L.spiritChips, NUTS[lang]]);
      await catbar({ page, lang }).getByRole('link', { name: NUTS[lang] }).click();
      await expect(section.getByRole('heading')).toBeInViewport();
      expect(await idsTwice(page)).toEqual([]);

      // the menu's structured data: the cocktails, then each Section shown, at its slug, its Categories in it
      expect(await menuData(page)).toEqual([
        ['#cocktails', []], ['#shots', [L.shots]], ['#spirits', L.spiritChips], ['#nuts', [NUTS[lang]]]
      ]);
    }
  });

  test('a Section’s look and place follow the Admin: a List draws each Category open under its name and pour, with one chip; switched to an Accordion and moved first, it folds, first, with a chip per fold; #juices lands in either look; the descriptions are the Admin’s words alone', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const FREE = 'Без алкохол';
    const free = await addSection({ backend, section: { slug: 'alcohol-free', name: { bg: FREE, en: 'Alcohol-free' }, description: null, look: 'list', position: 4 } });
    await editCategories({ backend, changes: { soft: category => ({ ...category, section: free.id, position: 1 }) } });
    await addCategory({
      backend,
      category: {
        slug: 'juices', section: free.id, name: { bg: 'Фрешове', en: 'Fresh juices' }, servingSize: both('250 ml'), position: 2,
        items: [newItem({ name: { bg: 'Портокал', en: 'Orange' }, price: 600 })]
      }
    });
    await editSections({ backend, changes: { spirits: section => ({ ...section, description: { bg: 'Уиски и още.', en: 'Whisky and more.' } }) } });
    const spiritChips = T.bg.spiritChips.filter(name => name !== 'Безалкохолни');

    // a List: each Category open, under its name, its pour under that (none without one), its slug its anchor
    await H.openMenu({ page, backend, lang: 'bg', now: H.OUTSIDE_HAPPY_HOUR });
    const section = sectionNamed({ page, name: FREE });
    await expect(section.getByRole('heading', { level: 3 })).toHaveText(['Безалкохолни', 'Фрешове']);
    await expect(section.getByText('По 250 ml.', { exact: true })).toBeVisible();
    await expect(section.getByText(/^По /)).toHaveCount(1);
    await expect(section.locator('details')).toHaveCount(0);
    await expect(section.locator('#soft .mrow')).toHaveCount(3);
    await expect(section.locator('#juices .mrow')).toHaveText([/^Портокал\s*6 €$/]);
    expect(await background(section)).not.toBe('rgba(0, 0, 0, 0)');
    await expect(catbar({ page, lang: 'bg' }).getByRole('link')).toHaveText([T.bg.sig, T.bg.shots, T.bg.sets, ...spiritChips, FREE]);
    // the spirits' words are the Admin's: nothing added on the page
    const spirits = sectionNamed({ page, name: T.bg.spirits });
    await expect(spirits.getByText('Уиски и още.', { exact: true })).toBeVisible();
    await expect(spirits).not.toContainText('Мерим');
    const listed = await page.context().newPage();
    await H.openMenu({ page: listed, backend, lang: 'bg', hash: '#juices' });
    await expect(listed.locator('#juices').getByText('Портокал')).toBeInViewport();
    await listed.close();

    // an Accordion, first
    await editSections({
      backend,
      changes: {
        'alcohol-free': s => ({ ...s, look: 'accordion', position: 1 }), shots: s => ({ ...s, position: 2 }),
        sets: s => ({ ...s, position: 3 }), spirits: s => ({ ...s, position: 4 })
      }
    });
    await page.reload();
    await H.waitUntilFilled(page);
    const folds = section.locator('details');
    expect(await folds.evaluateAll(all => all.map(d => [d.id, d.open]))).toEqual([['soft', true], ['juices', false]]);
    await expect(folds.locator('summary')).toHaveText([/^Безалкохолни\s*−50% отстъпка в happy hour\s*3\s*$/, /^Фрешове\s*−50% отстъпка в happy hour\s*250 ml · 1\s*$/]);   // with the seeded happy hour's tags (#68)
    await expect(section.getByRole('heading', { level: 3 })).toHaveCount(0);
    expect(await background(section)).toBe('rgba(0, 0, 0, 0)');
    expect(await topOf(section)).toBeLessThan(await topOf(sectionNamed({ page, name: T.bg.shots })));
    expect(await topOf(page.locator('#cocktails'))).toBeLessThan(await topOf(section));
    await expect(catbar({ page, lang: 'bg' }).getByRole('link')).toHaveText([T.bg.sig, 'Безалкохолни', 'Фрешове', T.bg.shots, T.bg.sets, ...spiritChips]);
    const folded = await page.context().newPage();
    await H.openMenu({ page: folded, backend, lang: 'en', hash: '#juices' });
    await expect(folded.locator('#juices')).toHaveJSProperty('open', true);
    await expect(folded.locator('#juices > summary')).toBeInViewport();
    expect(await idsTwice(folded)).toEqual([]);
  });

  test('a fold whose slug its own Section holds still has its chip: Shots switched to an Accordion, the chip «Шотове» leads to #shots and opens the fold', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    await editSections({ backend, changes: { shots: s => ({ ...s, look: 'accordion' }) } });
    await H.openMenu({ page, backend, lang: 'bg' });
    // by its id, not its name: Firefox under Playwright crashes on a second read inside a named region (tests/helpers.js)
    const shots = page.locator('#shots');
    const fold = shots.locator('details');
    await expect(fold).toHaveCount(1);
    await expect(catbar({ page, lang: 'bg' }).getByRole('link')).toHaveText([T.bg.sig, T.bg.shots, T.bg.sets, ...T.bg.spiritChips]);
    const chip = catbar({ page, lang: 'bg' }).getByRole('link', { name: T.bg.shots, exact: true });
    await expect(chip).toHaveAttribute('href', '#shots');

    // closed by the guest, the chip opens it again
    await fold.locator('summary').click();
    await expect(fold).toHaveJSProperty('open', false);
    await page.evaluate(() => scrollTo(0, 0));
    await chip.click();
    await expect(page).toHaveURL(/#shots$/);
    await expect(fold).toHaveJSProperty('open', true);
    await expect(shots.getByRole('heading', { level: 2 })).toBeInViewport();
    expect(await idsTwice(page)).toEqual([]);
  });

  test('a fold further down whose slug is taken: Spirits gains a Category «spirits»; its chip, in the folds’ order, leads to the Section and opens that fold; the bar marks it only at its fold', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const spirits = (await backend.callAsAdmin({ path: '/admin/sections' })).find(section => section.slug === 'spirits');
    await addCategory({
      backend,
      category: {
        slug: 'spirits', section: spirits.id, name: { bg: 'Още спиртни', en: 'More spirits' }, servingSize: both('50 ml'), position: 11,
        items: [newItem({ name: { bg: 'Ракия', en: 'Rakia' }, price: 500 })]
      }
    });
    await page.setViewportSize(H.VIEWPORTS.phone);
    await H.openMenu({ page, backend, lang: 'en' });
    const bar = catbar({ page, lang: 'en' });
    // by its id, not its name: Firefox under Playwright crashes on a second read inside a named region (tests/helpers.js)
    const section = page.locator('#spirits');
    const fold = section.locator('details').filter({ hasText: 'More spirits' });
    await expect(fold).toHaveJSProperty('open', false);
    await expect(bar.getByRole('link')).toHaveText([T.en.sig, T.en.shots, T.en.sets, ...T.en.spiritChips, 'More spirits']);
    const chip = bar.getByRole('link', { name: 'More spirits', exact: true });
    await expect(chip).toHaveAttribute('href', '#spirits');

    await chip.click();
    await expect(page).toHaveURL(/#spirits$/);
    await expect(section.getByRole('heading', { level: 2 })).toBeInViewport();
    await expect(fold).toHaveJSProperty('open', true);
    // the bar marks a fold's chip at its fold: at the vodka the vodka's, at this fold its own
    await section.locator('#vodka').evaluate(el => el.scrollIntoView());
    await expect(bar.getByRole('link', { name: 'Vodka', exact: true })).toHaveAttribute('aria-current', 'true');
    await fold.evaluate(el => el.scrollIntoView());
    await expect(chip).toHaveAttribute('aria-current', 'true');
    expect(await idsTwice(page)).toEqual([]);
  });

  test('a Category whose slug is a Section heading’s id (menu-section-2-h) leaves the heading its id: each Section is named by its heading, no id twice', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const shots = (await backend.callAsAdmin({ path: '/admin/sections' })).find(section => section.slug === 'shots');
    await addCategory({
      backend,
      category: {
        slug: 'menu-section-2-h', section: shots.id, name: { bg: 'Горещи шотове', en: 'Hot shots' }, servingSize: null, position: 2,
        items: [newItem({ name: { bg: 'Inferno', en: 'Inferno' }, price: 400 })]
      }
    });
    await H.openMenu({ page, backend, lang: 'bg' });
    await expect(sectionNamed({ page, name: T.bg.sets })).toHaveCount(1);
    await expect(sectionNamed({ page, name: T.bg.shots }).getByRole('heading', { level: 3 })).toHaveText([T.bg.shots, 'Горещи шотове']);
    expect(await idsTwice(page)).toEqual([]);
  });

  test('reading a List’s Category, the language switch opens the other menu at it', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const shots = (await backend.callAsAdmin({ path: '/admin/sections' })).find(section => section.slug === 'shots');
    await addCategory({
      backend,
      category: {
        slug: 'hot', section: shots.id, name: { bg: 'Горещи шотове', en: 'Hot shots' }, servingSize: null, position: 2,
        items: [newItem({ name: { bg: 'Inferno', en: 'Inferno' }, price: 400 })]
      }
    });
    await H.openMenu({ page, backend, lang: 'bg' });
    await page.locator('#hot').evaluate(el => el.scrollIntoView());
    await page.evaluate(() => scrollBy(0, 40));
    const toEnglish = page.getByRole('group', { name: H.CHROME.bg.langGroup }).getByRole('link', { name: 'EN' });
    await expect(toEnglish).toHaveAttribute('href', /#hot$/);
    await toEnglish.click();
    await H.waitUntilFilled(page);
    await expect(page).toHaveURL(/\/en\/mainmenu\/index\.html.*#hot$/);
    await expect(page.locator('#hot').getByText('Hot shots', { exact: true })).toBeInViewport();
  });
});

test.describe('the page\'s own ids', () => {
  test('every id on the menu, in both languages, with and without a Special night that shows the regular menu, is one the backend keeps for the page (so no Section may take it) or one from the data: a slug, or a night’s own group’s id', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    // a List with two Categories of their own, so a Category's own id is on the page too
    const nuts = await addSection({ backend, section: { slug: 'nuts', name: both('Nuts'), description: null, look: 'list', position: 4 } });
    for (const [position, slug] of [[1, 'almonds'], [2, 'cashews']]) {
      await addCategory({ backend, category: { slug, section: nuts.id, name: both(slug), servingSize: null, position, items: [newItem({ name: both(slug), price: 400 })] } });
    }
    const slugsOf = async ({ path: list }) => (await backend.callAsAdmin({ path: list })).map(one => one.slug);
    const slugs = (await Promise.all(['/admin/sections', '/admin/categories', '/admin/cocktails'].map(list => slugsOf({ path: list })))).flat();
    const everyLanguage = async ({ fromData }) => {
      for (const lang of ['bg', 'en']) {
        await H.openMenu({ page, backend, lang });
        expect(await strangeIds({ page, fromData }), `${H.page(lang, 'menu').name}: ids neither the page's own nor from the data`).toEqual([]);
      }
    };
    await everyLanguage({ fromData: slugs });

    // a night of its own group, a picked cocktail and a picked Category, the regular menu under them
    const ids = await idsOf(backend);
    const night = await backend.addSpecialNight({
      title: both('Halloween'), showsRegularMenu: true,
      menu: {
        ownGroups: [{ id: null, name: both('Potions'), servingSize: null, items: [newItem({ name: both('Brew'), price: 700 })] }],
        picks: [{ kind: 'cocktail', id: ids.Tarator, nightPrice: 800 }, { kind: 'category', id: ids['Шотове'], nightPrice: null }]
      }
    });
    await switchOn({ backend, night });
    await everyLanguage({ fromData: [...slugs, ...night.menu.ownGroups.map(group => group.id)] });
    await expect(page.getByRole('main').getByRole('region', { name: 'Regular menu', exact: true })).toBeVisible();
  });
});

test.describe('a backend from before #60', () => {
  test('an answer without `sections` throws nothing on the page: the structured data keeps the cocktails’ section alone, and the Sections’ box says it isn’t available', async ({ page }) => {
    const thrown = [];
    page.on('pageerror', e => thrown.push(e.message));
    await page.route(`${sharedBackendUrl()}/public/categories`, async route => {
      const response = await route.fetch();
      const { sections, ...before } = await response.json();
      await route.fulfill({ response, json: before });
    });
    await H.openPage(page, H.page('bg', 'menu').path);
    await H.waitUntilFilled(page.locator('#menu-sections'), { state: 'unavailable' });
    await expect(page.locator('#menu-sections .v2-unavail')).toBeVisible();
    await page.evaluate(() => new Promise(done => setTimeout(done, 100)));   // a rejection no one handles is told a moment later
    expect(await menuData(page)).toEqual([['#cocktails', []]]);
    expect(thrown, 'errors that reached the page').toEqual([]);
  });
});

test.describe('under a Special night that shows the regular menu (#59)', () => {
  test('every Section shows in the regular menu, as on the page, less the Categories the night picks: one left with nothing isn’t there; each keeps its slug when the night leaves it free', async ({ page, privateBackend }) => {
    const backend = privateBackend;
    const nuts = await addSection({ backend, section: { slug: 'nuts', name: { bg: 'Ядки', en: 'Nuts' }, description: null, look: 'list', position: 4 } });
    await addCategory({ backend, category: { slug: 'nuts', section: nuts.id, name: { bg: 'Ядки', en: 'Nuts' }, servingSize: null, position: 1, items: [newItem({ name: { bg: 'Бадеми', en: 'Almonds' }, price: 400 })] } });
    const ids = await idsOf(backend);
    const night = await backend.addSpecialNight({
      title: { bg: 'Хелоуин', en: 'Halloween' }, showsRegularMenu: true,
      menu: { ownGroups: [], picks: [{ kind: 'category', id: ids['Шотландско уиски'], nightPrice: null }, { kind: 'category', id: ids['Ядки'], nightPrice: null }] }
    });
    await switchOn({ backend, night });
    await H.openMenu({ page, backend, lang: 'en' });
    const main = page.getByRole('main');
    const regular = main.getByRole('region', { name: 'Regular menu', exact: true });

    // the night's own: its picked Categories, the nuts at #nuts
    await expect(main.getByRole('region', { name: 'Nuts', exact: true })).toHaveAttribute('id', 'nuts');
    await expect(regular.getByRole('region', { name: 'Nuts', exact: true }), 'the nuts once, in the night’s part').toHaveCount(0);
    // the regular menu: the starting three, in order, each at its slug, the spirits less the Scotch whisky
    const sections = ['Shots', 'Sets', 'Spirits'].map(name => regular.getByRole('region', { name, exact: true }));
    for (const [i, id] of ['shots', 'sets', 'spirits'].entries()) await expect(sections[i]).toHaveAttribute('id', id);
    expect(await topOf(sections[0])).toBeLessThan(await topOf(sections[1]));
    expect(await topOf(sections[1])).toBeLessThan(await topOf(sections[2]));
    await expect(sections[0].getByText('25 ml each.', { exact: true })).toBeVisible();
    await expect(sections[2].locator('details')).toHaveCount(9);
    await expect(sections[2].locator('details').filter({ hasText: 'Scotch whisky' })).toHaveCount(0);
    expect(await background(sections[0])).not.toBe('rgba(0, 0, 0, 0)');
    // the category bar: the night's parts, then one chip for the regular menu, none for its Sections
    await expect(catbar({ page, lang: 'en' }).getByRole('link').filter({ visible: true })).toHaveText(['Scotch whisky', 'Nuts', 'Regular menu']);
    expect(await idsTwice(page)).toEqual([]);

    // a link to a Section the night leaves free lands in the regular menu
    const guest = await page.context().newPage();
    await H.openMenu({ page: guest, backend, lang: 'bg', hash: '#sets' });
    await expect(guest.getByRole('main').getByRole('region', { name: 'Редовно меню', exact: true }).locator('section#sets').getByRole('heading', { name: 'Сетове' })).toBeInViewport();
    await H.expectNoSeriousA11yViolations(guest);
  });
});
