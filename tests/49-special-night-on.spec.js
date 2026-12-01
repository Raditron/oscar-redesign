// #49 Special nights, slice 3 of 4 (#46): an Admin switches a night on and off in the panel, and while one is on, the
// menu page (/mainmenu/, /en/mainmenu/) shows it in place of the regular menu: its Banner right under the header, its
// title (the page's one h1, not lit) and short text, then its menu in the fixed order (its own groups, the picked
// signature cocktails as cards, the picked classic ones as rows, the picked categories as a heading and rows). No
// regular menu, no happy hour line, no base-spirit filter; the header and footer as ever. The page knows which before it
// draws anything of the menu, so the regular menu never flashes; when the night can't be had or drawn it shows the
// regular menu, as with none on, and it never stays unseen for good. The home page doesn't change. One night is on at a
// time: switching on another asks first, then swaps them. While one is on, a strip across the top of every admin page
// says so, with a button that switches it off.
//
// Every test switches a night on, so each runs against a backend of its own (the privateBackend fixture,
// tests/backend.js): on the shared one it would show on every other spec's menu page.
const { test, expect } = require('./backend');
const H = require('./helpers');

const ADMIN = '/admin/';

const WORDS = {
  bg: {
    menu: 'Меню', cats: 'Категории', filter: 'По основа', sig: 'Авторски коктейли', classics: 'Класически коктейли',
    shots: 'Шотове', spirits: 'Уиски, джин, вино, бира.', other: 'EN', nx0: 'Касовата бележка тук струва нещо.',
    sigSum: '1 коктейл за 8 €.', classicsSum: '1 коктейл за 9 €.', pour: 'По 50 ml.'
  },
  en: {
    menu: 'Menu', cats: 'Categories', filter: 'By base spirit', sig: 'Signature cocktails', classics: 'Classic cocktails',
    shots: 'Shots', spirits: 'Whisky, gin, wine, beer.', other: 'BG', nx0: 'Your receipt here is worth something.',
    sigSum: '1 cocktail, €8.', classicsSum: '1 cocktail, €9.', pour: '50 ml each.'
  }
};

/** A Negroni, a Classic cocktail, as the admin panel sends it (the seed has none). */
const NEGRONI = {
  slug: 'negroni', name: 'Negroni', signature: false, slogan: null, description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin', volumeMl: 120, price: 900, accentColour: null, featured: false, hidden: false, position: 1
};
const HALLOWEEN = {
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: { bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' }
};
/** The Banner's words: tests/backend.js gives every night's Banner these unless told otherwise. */
const BANNER_ALT = { bg: 'Оскар клуб: барът вечер', en: 'Oscar Club: the bar at night' };

/** A line of an own group, as the admin panel sends a new one. */
const line = (bg, en, price, hidden = false) => ({ id: null, name: { bg, en }, note: null, price, hidden });
/** A night with one line of its own, named the same in both languages. */
const plainNight = name => ({
  title: { bg: name, en: name },
  menu: { ownGroups: [{ id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: null, items: [line('Отвара', 'Brew', 700)] }], picks: [] }
});

/** The ids of the regular menu's Cocktails and Categories, by their names (a Category's Bulgarian one). */
async function idsOf(backend) {
  const cocktails = await backend.callAsAdmin({ path: '/admin/cocktails' });
  const categories = await backend.callAsAdmin({ path: '/admin/categories' });
  return Object.fromEntries([...cocktails.map(c => [c.name, c.id]), ...categories.map(c => [c.name.bg, c.id])]);
}

/**
 * Halloween, with every part of a menu: an own group «Отвари» (50 ml) with a line at 8 €, one whose price isn't
 * confirmed and a hidden one; Tarator (signature) at 8 € for the night, a Negroni (classic) at its own 9 €, and Scotch
 * whisky. Added to `backend`, not switched on.
 */
async function addHalloween(backend) {
  await backend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: NEGRONI });
  const ids = await idsOf(backend);
  return backend.addSpecialNight({
    ...HALLOWEEN,
    menu: {
      ownGroups: [{
        id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: { bg: '50 ml', en: '50 ml' },
        items: [line('Вещерска отвара', 'Witch’s brew', 800), line('Кървава луна', 'Blood moon', null), line('Призрак', 'Ghost', 500, true)]
      }],
      picks: [
        { kind: 'cocktail', id: ids.Tarator, nightPrice: 800 },
        { kind: 'cocktail', id: ids.Negroni, nightPrice: null },
        { kind: 'category', id: ids['Шотландско уиски'], nightPrice: null }
      ]
    }
  });
}

const switchOn = ({ backend, night }) => backend.callAsAdmin({ method: 'POST', path: `/admin/special-nights/${night.id}/on` });
/** The English titles of the nights the backend says are on. */
const titlesOn = async backend => (await backend.callAsAdmin({ path: '/admin/special-nights' })).filter(n => n.on).map(n => n.title.en);

/* ---- the admin panel ---- */
const section = page => page.getByRole('region', { name: 'Специални вечери' });
const list = page => section(page).getByRole('list', { name: /^Вечерите/ });
/** The row of the night whose Bulgarian title is `title`, exactly. */
const row = ({ page, title }) => list(page).getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });
/** The strip across the top of every admin page while a night is on. */
const strip = page => page.getByRole('banner').getByRole('region', { name: 'Включената вечер' });

/** Sign in to the panel on `backend`'s data and open its Special nights section. */
async function openNights({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
  await expect(section(page).getByRole('heading', { level: 1 })).toHaveText('Специални вечери');
  await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
}

/* ---- the menu page ---- */
const catbar = ({ page, lang }) => page.getByRole('navigation', { name: WORDS[lang].cats });
/** Open the menu page in `lang` on `backend`'s data, every part landed. */
async function openMenu({ page, backend, lang, hash = '' }) {
  await H.openPage(page, H.page(lang, 'menu').path + hash, { backend: backend.url });
  await H.waitUntilFilled(page);
}
/** Exactly these words, as the eye reads them: in capitals where the display face sets them so. */
const exactly = words => new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

/** The main part of the page as assistive technology reads it, to compare the page with itself. */
const readAloud = page => page.getByRole('main').ariaSnapshot();

test.describe('the menu page while a night is on', () => {
  for (const lang of ['bg', 'en']) {
    const W = WORDS[lang];
    test(`${H.page(lang, 'menu').name}: its Banner right under the header, its title (the one h1, not lit) and text, then its menu in the fixed order; no regular menu, happy hour line or filter, a chip for each part; the axe scan passes`, async ({ page, privateBackend }) => {
      const night = await addHalloween(privateBackend);
      await switchOn({ backend: privateBackend, night });
      const network = H.watchNetwork(page);
      await openMenu({ page, backend: privateBackend, lang });
      const main = page.getByRole('main');

      // the Banner, whole, the first thing under the header, its room kept before it arrives
      const banner = main.getByRole('img', { name: BANNER_ALT[lang] });
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('width', '1200');
      await expect(banner).toHaveAttribute('height', '630');
      await expect(banner).toHaveAttribute('src', `${privateBackend.url}/${night.banner.path}`);
      const headerBottom = (await page.getByRole('banner').boundingBox()).y + (await page.getByRole('banner').boundingBox()).height;
      expect(Math.abs((await banner.boundingBox()).y - headerBottom), 'right under the header').toBeLessThan(1.5);
      await expect.poll(() => banner.evaluate(img => img.complete && img.naturalWidth > 0), { message: 'it loads' }).toBe(true);

      // the title is the page's one h1, in the display face's capitals and not lit; then the short text
      const h1 = page.getByRole('heading', { level: 1 });
      await expect(h1).toHaveText(HALLOWEEN.title[lang]);
      await expect(h1).toHaveCount(1);
      expect(await h1.evaluate(el => [getComputedStyle(el).textTransform, getComputedStyle(el).textShadow])).toEqual(['uppercase', 'none']);
      await expect(main.getByText(HALLOWEEN.shortText[lang], { exact: true })).toBeVisible();

      // the menu, in the fixed order: own groups, signature cards, classic rows, categories (then the NX0 strip, as ever)
      await expect(main.getByRole('heading', { level: 2 }).filter({ visible: true })).toHaveText([
        lang === 'bg' ? 'Отвари' : 'Potions', W.sigSum, W.classicsSum, lang === 'bg' ? 'Шотландско уиски' : 'Scotch whisky', W.nx0
      ].map(exactly), { useInnerText: true });
      // an own group: its pour, and its lines as the menu's rows (a price not confirmed is a dash; a hidden line isn't there)
      const potions = main.getByRole('region', { name: lang === 'bg' ? 'Отвари' : 'Potions' });
      await expect(potions.getByText(W.pour)).toBeVisible();
      await expect(potions.locator('.mrow')).toHaveText([
        lang === 'bg' ? /^Вещерска отвара\s*8 €$/ : /^Witch’s brew\s*€8$/,
        lang === 'bg' ? /^Кървава луна\s*—$/ : /^Blood moon\s*—$/
      ]);
      // the picked signature cocktail: its card, as on the regular menu, at the night's price, its slug its anchor
      const card = main.getByRole('article');
      await expect(card).toHaveCount(1);
      await expect(card).toHaveAttribute('id', 'tarator');
      await expect(card.getByRole('heading', { name: 'Tarator' })).toBeVisible();
      await expect(card).toContainText(lang === 'bg' ? '8 €' : '€8');
      await expect(card.getByRole('img')).toBeVisible();
      // the picked classic: its row, at its own price
      await expect(main.getByRole('region', { name: W.classicsSum }).locator('.mrow')).toHaveText([lang === 'bg' ? /^Negroni · 120 ml\s*9 €\s*джин, Кампари, червен вермут$/ : /^Negroni · 120 ml\s*€9\s*gin, Campari, red vermouth$/]);
      // the picked category: its name and its rows, always open (no accordion)
      const whisky = main.getByRole('region', { name: lang === 'bg' ? 'Шотландско уиски' : 'Scotch whisky' });
      await expect(whisky.locator('.mrow')).toHaveCount(7);
      await expect(whisky.locator('.mrow').first()).toBeVisible();
      await expect(main.locator('details')).toHaveCount(0);

      // nothing of the regular menu: its title and happy hour line, the filter, the shots, the spirits
      await expect(page.getByRole('heading', { name: W.menu, exact: true })).toHaveCount(0);
      await expect(main.getByText('Happy hour')).toBeHidden();
      await expect(page.getByRole('group', { name: W.filter })).toBeHidden();
      await expect(page.getByRole('heading', { name: W.spirits })).toBeHidden();
      await expect(page.locator('#shots')).toBeHidden();
      await expect(page.locator('#spirits')).toBeHidden();
      // the category bar: a chip for each part that is there, and nothing else
      await expect(catbar({ page, lang }).getByRole('link').filter({ visible: true })).toHaveText([
        lang === 'bg' ? 'Отвари' : 'Potions', W.sig, W.classics, lang === 'bg' ? 'Шотландско уиски' : 'Scotch whisky'
      ]);
      await catbar({ page, lang }).getByRole('link', { name: lang === 'bg' ? 'Шотландско уиски' : 'Scotch whisky' }).click();
      await expect(whisky).toBeInViewport();

      // the header and footer as ever
      await expect(page.getByRole('banner').getByRole('link', { name: '+359 899 666 633' })).toBeVisible();
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Instagram' })).toBeVisible();
      H.expectCleanNetwork(network);
      await page.evaluate(() => scrollTo(0, 0));
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test('a picked cocktail keeps its anchor, and the language switch the part you read; a link to a part that isn’t there leaves the page at the top', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend);
    await switchOn({ backend: privateBackend, night });

    await openMenu({ page, backend: privateBackend, lang: 'bg', hash: '#tarator' });
    await expect(page.getByRole('article').filter({ hasText: 'Tarator' })).toBeInViewport();

    // as a visitor scrolls: until then the page keeps the part its link named (#tarator) in place
    await page.mouse.wheel(0, 1);
    await page.evaluate(() => document.getElementById('whisky').scrollIntoView());
    await expect(page.getByRole('banner').getByRole('link', { name: 'EN', exact: true })).toHaveAttribute('href', /#whisky$/);

    for (const hash of ['#shots', '#vodka']) {
      const guest = await page.context().newPage();
      await openMenu({ page: guest, backend: privateBackend, lang: 'en', hash });
      await guest.waitForLoadState('load');
      await guest.evaluate(() => new Promise(done => setTimeout(done, 300)));
      expect(await guest.evaluate(() => scrollY), `${hash}: at the top`).toBe(0);
      await expect(guest.getByRole('heading', { level: 1 })).toBeInViewport();
    }
  });

  test('a picked category whose slug is a regular section’s id (the shots: #shots) has its chip and its anchor, and a link to it lands on it', async ({ page, privateBackend }) => {
    const ids = await idsOf(privateBackend);
    const night = await privateBackend.addSpecialNight({ ...HALLOWEEN, menu: { ownGroups: [], picks: [{ kind: 'category', id: ids['Шотове'], nightPrice: null }] } });
    await switchOn({ backend: privateBackend, night });

    await openMenu({ page, backend: privateBackend, lang: 'en', hash: '#shots' });
    const shots = page.getByRole('main').getByRole('region', { name: 'Shots', exact: true });
    await expect(shots.locator('.mrow').first()).toBeVisible();
    await expect(shots).toHaveAttribute('id', 'shots');
    await expect(page.locator('[id="shots"]'), 'never two by one id').toHaveCount(1);
    await expect(shots).toBeInViewport();
    await expect(catbar({ page, lang: 'en' }).getByRole('link').filter({ visible: true })).toHaveText(['Shots']);

    await page.mouse.wheel(0, 1);
    await page.evaluate(() => scrollTo(0, 0));
    await catbar({ page, lang: 'en' }).getByRole('link', { name: 'Shots' }).click();
    await expect(shots).toBeInViewport();
  });

  test('the menu’s structured data stays the regular menu’s, its sections’ categories and all', async ({ page, privateBackend }) => {
    const menuData = () => page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map(script => JSON.parse(script.textContent)).find(data => data['@type'] === 'Menu'));
    const night = await addHalloween(privateBackend);
    await openMenu({ page, backend: privateBackend, lang: 'en' });
    const regular = await menuData();
    expect(regular.hasMenuSection.find(s => s.url.endsWith('#spirits')).hasMenuSection.length, 'the spirits’ categories').toBeGreaterThan(0);

    await switchOn({ backend: privateBackend, night });
    await page.reload();
    await H.waitUntilFilled(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halloween');
    expect(await menuData()).toEqual(regular);
  });

  test('a night whose menu guests can’t see anything of shows its Banner, title and text, and no part and no chip', async ({ page, privateBackend }) => {
    const ids = await idsOf(privateBackend);
    const night = await privateBackend.addSpecialNight({ ...HALLOWEEN, menu: { ownGroups: [], picks: [{ kind: 'cocktail', id: ids.Tarator, nightPrice: null }] } });
    await switchOn({ backend: privateBackend, night });
    const tarator = (await privateBackend.callAsAdmin({ path: '/admin/cocktails' })).find(c => c.slug === 'tarator');
    const { id, photo, ...details } = tarator;
    await privateBackend.callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${id}`, body: { ...details, hidden: true } });

    await openMenu({ page, backend: privateBackend, lang: 'bg' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    await expect(page.getByRole('main').getByRole('img', { name: BANNER_ALT.bg })).toBeVisible();
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('heading', { level: 2 }).filter({ visible: true })).toHaveText([exactly(WORDS.bg.nx0)], { useInnerText: true });
    await expect(catbar({ page, lang: 'bg' })).toBeHidden();
    await H.expectNoSeriousA11yViolations(page);
  });
});

test.describe('the menu page knows before it draws', () => {
  /**
   * Notes, from the very first frame, whether any of the regular menu's own words has shown: its title, its happy hour
   * line, the shots' chip, the spirits' heading. Read back with shownRegularParts().
   */
  const watchRegularParts = page => page.addInitScript(() => {
    window.__regularShown = new Set();
    const shown = el => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
    const look = () => {
      const parts = {
        title: document.getElementById('menu-h'),
        happyHour: document.querySelector('.menu-head .v2-hh'),
        shotsChip: document.querySelector('.catnav a[href="#shots"]'),
        spirits: document.getElementById('sp-h')
      };
      for (const [name, el] of Object.entries(parts)) if (shown(el)) window.__regularShown.add(name);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const shownRegularParts = page => page.evaluate(() => [...window.__regularShown].sort());

  /**
   * Hold GET /public/special-night back until release() is called. Returns release(), and `landed`: a promise of the
   * menu's other reads (the categories, the cocktails) having been answered meanwhile.
   */
  async function holdTheNight({ page, backend }) {
    let release;
    const held = new Promise(go => { release = go; });
    await page.route(`${backend.url}/public/special-night`, async route => { await held; await route.continue(); });
    const landed = Promise.all(['/public/categories', '/public/cocktails'].map(path => page.waitForResponse(`${backend.url}${path}`)));
    return { release: () => release(), landed };
  }

  test('while the night is on its way the regular menu never shows, though the menu’s other parts have landed; then the night does', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend);
    await switchOn({ backend: privateBackend, night });
    await watchRegularParts(page);
    const { release, landed } = await holdTheNight({ page, backend: privateBackend });
    await H.openPage(page, H.page('bg', 'menu').path, { backend: privateBackend.url });
    await landed;
    await page.evaluate(() => new Promise(done => setTimeout(done, 500)));
    // the regular menu's parts wait for the night, drawing nothing
    await expect(page.locator('#shots')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#cocktails')).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
    await expect(page.locator('#spirits details'), 'nothing of the regular menu is drawn').toHaveCount(0);

    release();
    await H.waitUntilFilled(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    expect(await shownRegularParts(page)).toEqual([]);
    await expect(page.locator('#spirits details')).toHaveCount(0);
  });

  test('with no night on, the regular menu waits for the answer too, then shows as ever', async ({ page, privateBackend }) => {
    await watchRegularParts(page);
    const { release, landed } = await holdTheNight({ page, backend: privateBackend });
    await H.openPage(page, H.page('en', 'menu').path, { backend: privateBackend.url });
    await landed;
    await page.evaluate(() => new Promise(done => setTimeout(done, 300)));
    await expect(page.locator('#shots')).toHaveAttribute('aria-busy', 'true');
    expect(await shownRegularParts(page), 'nothing yet').toEqual([]);

    release();
    await H.waitUntilFilled(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Menu');
    await expect(page.locator('#spirits details')).toHaveCount(10);
    expect(await shownRegularParts(page)).toEqual(['happyHour', 'shotsChip', 'spirits', 'title']);
  });
});

test.describe('the menu page shows the regular menu when the night can’t be shown', () => {
  /** Open the menu page in `lang` on `backend`'s data and wait for the regular menu's parts to land. */
  async function openRegularMenu({ page, backend, lang = 'bg' }) {
    await H.openPage(page, H.page(lang, 'menu').path, { backend: backend.url });
    for (const id of ['#cocktails', '#shots', '#spirits']) await H.waitUntilFilled(page.locator(id));
  }

  const failures = {
    'answers 500': route => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '' }),
    'is cut off': route => route.abort()
  };
  for (const [how, fail] of Object.entries(failures)) {
    test(`a night is on, but its read ${how}: the regular menu, as with none on`, async ({ page, privateBackend }) => {
      const night = await addHalloween(privateBackend);
      await openRegularMenu({ page, backend: privateBackend });
      const before = await readAloud(page);

      await switchOn({ backend: privateBackend, night });
      await page.route(`${privateBackend.url}/public/special-night`, fail);
      await page.reload();
      await openRegularMenu({ page, backend: privateBackend });
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Меню');
      expect(await readAloud(page)).toEqual(before);
    });
  }

  test('a night is on, but it can’t be drawn half-way through (its signature cocktail comes without a photo): the regular menu, as with none on, and nothing of the night', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend);
    await openRegularMenu({ page, backend: privateBackend });
    const before = await readAloud(page);

    await switchOn({ backend: privateBackend, night });
    await page.route(`${privateBackend.url}/public/special-night`, async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.menu.signatureCocktails[0].photo = null;   // its own group is drawn by then
      return route.fulfill({ response, json });
    });
    await page.reload();
    await openRegularMenu({ page, backend: privateBackend });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Меню');
    expect(await readAloud(page)).toEqual(before);
  });
});

test.describe('the menu page never stays unseen', () => {
  const title = page => page.getByRole('heading', { level: 1, name: 'Меню' });

  test('a night is on, but a region of the script throws before the night’s is reached: the menu shows all the same, as the regular one', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend);
    await switchOn({ backend: privateBackend, night });
    // the script, with a region near its start that throws: none after it runs, the night's included
    await page.route('**/js/main.js', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/^\/\/ \[#12 catbar\]/m, 'throw new Error("a region that throws");\n$&');
      return route.fulfill({ response, body });
    });
    const thrown = page.waitForEvent('pageerror');
    await H.openPage(page, H.page('bg', 'menu').path, { backend: privateBackend.url });
    expect((await thrown).message).toContain('a region that throws');

    await expect(page.locator('.v2-v1menu')).toHaveAttribute('data-oc-menu', 'regular');
    await expect(title(page)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Категории' }).getByRole('link', { name: 'Шотове' })).toBeVisible();
  });

  test('the script never runs: the regular menu’s own words show after a while all the same, never before the page could have had its answer', async ({ page, privateBackend }) => {
    await page.route('**/js/main.js', route => route.abort());
    await H.openPage(page, H.page('bg', 'menu').path, { backend: privateBackend.url });
    await page.waitForLoadState('load');
    await expect(title(page), 'unseen while the answer could still come').toBeHidden();

    // the time it waits: run on past it (15 s, longer than a read is waited for)
    const waits = await page.evaluate(() => document.getAnimations()
      .filter(a => a.effect && a.effect.target && a.effect.target.closest('.v2-v1menu'))
      .map(a => { const { delay } = a.effect.getTiming(); a.finish(); return delay; }));
    expect(new Set(waits)).toEqual(new Set([15000]));
    await expect(title(page)).toBeVisible();
    await expect(page.locator('.v2-v1menu')).not.toHaveAttribute('data-oc-menu');
  });
});

test.describe('switching nights on and off in the admin panel', () => {
  test('an admin switches a night on: both menu pages show it; switched off, after a reload the regular menu is back exactly as before', async ({ page, privateBackend }) => {
    await addHalloween(privateBackend);
    const guest = await page.context().newPage();
    const before = {};
    for (const lang of ['bg', 'en']) {
      await openMenu({ page: guest, backend: privateBackend, lang });
      before[lang] = await readAloud(guest);
    }

    await openNights({ page, backend: privateBackend });
    await expect(strip(page), 'no night is on').toBeHidden();
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Включи' }).click();
    await expect(said({ page, text: '„Хелоуин“ е включена.' })).toBeVisible();
    await expect(row({ page, title: 'Хелоуин' })).toContainText('Включена');
    expect(await titlesOn(privateBackend)).toEqual(['Halloween']);

    for (const lang of ['bg', 'en']) {
      await openMenu({ page: guest, backend: privateBackend, lang });
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(HALLOWEEN.title[lang]);
      await expect(guest.getByRole('main').getByRole('img', { name: BANNER_ALT[lang] })).toBeVisible();
      await expect(guest.getByRole('main').getByText(HALLOWEEN.shortText[lang])).toBeVisible();
      await expect(guest.getByRole('main').getByRole('article')).toHaveCount(1);
      await expect(guest.getByRole('heading', { name: WORDS[lang].menu, exact: true })).toHaveCount(0);
      await expect(guest.getByRole('group', { name: WORDS[lang].filter })).toBeHidden();
    }

    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Изключи' }).click();
    await expect(said({ page, text: '„Хелоуин“ е изключена.' })).toBeVisible();
    await expect(strip(page)).toBeHidden();
    expect(await titlesOn(privateBackend)).toEqual([]);
    for (const lang of ['bg', 'en']) {
      await openMenu({ page: guest, backend: privateBackend, lang });
      expect(await readAloud(guest), `${lang}: the regular menu, as before`).toEqual(before[lang]);
    }
  });

  test('switching on another night while one is on asks first, then swaps them, and the menu page shows the other', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(plainNight('Хелоуин'));
    await privateBackend.addSpecialNight(plainNight('Нова година'));
    await switchOn({ backend: privateBackend, night: halloween });
    await openNights({ page, backend: privateBackend });

    const ask = page.getByRole('dialog', { name: 'Смяна на вечерта' });
    await row({ page, title: 'Нова година' }).getByRole('button', { name: 'Включи' }).click();
    await expect(ask).toContainText('„Хелоуин“ е включена. Да я изключа ли и да включа „Нова година“?');
    await expect(ask.getByRole('button', { name: 'Откажи' }), 'the safe answer first').toBeFocused();
    await ask.getByRole('button', { name: 'Откажи' }).click();
    await expect(ask).toBeHidden();
    expect(await titlesOn(privateBackend), 'nothing changed').toEqual(['Хелоуин']);

    await row({ page, title: 'Нова година' }).getByRole('button', { name: 'Включи' }).click();
    await ask.getByRole('button', { name: 'Смени' }).click();
    await expect(said({ page, text: '„Нова година“ е включена.' })).toBeVisible();
    expect(await titlesOn(privateBackend)).toEqual(['Нова година']);
    await expect(strip(page)).toContainText('„Нова година“ е включена');
    await expect(row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Включи' })).toBeVisible();

    const guest = await page.context().newPage();
    await openMenu({ page: guest, backend: privateBackend, lang: 'bg' });
    await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Нова година');
  });

  test('while a night is on, a strip across the top of every admin page says so, and its button switches it off; the night on can’t be deleted, and one with nothing on its menu can’t be switched on; the axe scan passes', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(plainNight('Хелоуин'));
    await privateBackend.addSpecialNight({ title: { bg: 'Чернова', en: 'Draft' } });
    await switchOn({ backend: privateBackend, night: halloween });
    await openNights({ page, backend: privateBackend });

    for (const tab of ['Събития', 'Заведение', 'Категории', 'Коктейли', 'Специални вечери']) {
      await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: tab }).click();
      await expect(strip(page), tab).toBeVisible();
      await expect(strip(page), tab).toContainText('„Хелоуин“ е включена');
    }
    await H.expectNoSeriousA11yViolations(page);

    // the night on: no deleting it, and the panel says why
    const remove = row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Изтрий' });
    await expect(remove).toBeDisabled();
    await expect(remove).toHaveAccessibleDescription('Включена е: изключи я, за да я изтриеш.');
    // a night with nothing on its menu: switching it on is refused, and the panel says why
    await row({ page, title: 'Чернова' }).getByRole('button', { name: 'Включи' }).click();
    await page.getByRole('dialog', { name: 'Смяна на вечерта' }).getByRole('button', { name: 'Смени' }).click();
    await expect(said({ page, text: '„Чернова“ не е включена: менюто на включена вечер не може да е празно. Добави ред или избери нещо от менюто на бара.' })).toBeVisible();
    expect(await titlesOn(privateBackend)).toEqual(['Хелоуин']);

    // the strip, from another section: switched off there, it goes, and the list says so
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Коктейли' }).click();
    await strip(page).getByRole('button', { name: 'Изключи' }).click();
    await expect(strip(page)).toBeHidden();
    await expect(page.getByRole('banner').getByRole('status')).toHaveText('„Хелоуин“ е изключена.');
    expect(await titlesOn(privateBackend)).toEqual([]);
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
    await expect(row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Включи' })).toBeVisible();
    await expect(row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Изтрий' })).toBeEnabled();
    await page.reload();
    await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(strip(page)).toBeHidden();
  });

  test('the strip comes from the list of nights alone: it shows on every section though the bar’s menu didn’t load, and its button works', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(plainNight('Хелоуин'));
    await switchOn({ backend: privateBackend, night: halloween });
    // the bar's categories fail to load, as the panel signs in
    await page.route(`${privateBackend.url}/admin/categories`, async route => {
      if (route.request().method() !== 'GET') return route.continue();
      return route.fulfill({ response: await route.fetch(), status: 500 });
    });
    await H.openPage(page, ADMIN, { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });

    for (const tab of ['Събития', 'Коктейли', 'Специални вечери']) {
      await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: tab }).click();
      await expect(strip(page), tab).toContainText('„Хелоуин“ е включена');
    }
    await strip(page).getByRole('button', { name: 'Изключи' }).click();
    await expect(page.getByRole('banner').getByRole('status')).toHaveText('„Хелоуин“ е изключена.');
    await expect(strip(page)).toBeHidden();
    expect(await titlesOn(privateBackend)).toEqual([]);
  });

  test('an edit to the night that is on shows on the menu page on reload, and in the strip at once', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(plainNight('Хелоуин'));
    await switchOn({ backend: privateBackend, night: halloween });
    const guest = await page.context().newPage();
    await openMenu({ page: guest, backend: privateBackend, lang: 'bg' });
    await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');

    await openNights({ page, backend: privateBackend });
    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const form = section(page).getByRole('form', { name: /специална вечер/ });
    await form.getByLabel('Заглавие на български').fill('Хелоуин 2026');
    await form.getByLabel('Кратък текст на български').fill('Тиквите са на бара.');
    await form.getByLabel('Кратък текст на английски').fill('The pumpkins are on the bar.');
    await form.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    await expect(strip(page)).toContainText('„Хелоуин 2026“ е включена');

    await guest.reload();
    await H.waitUntilFilled(guest);
    await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Хелоуин 2026');
    await expect(guest.getByRole('main').getByText('Тиквите са на бара.')).toBeVisible();

    // the night on can't be saved with nothing on its menu: the same words as switching on
    await row({ page, title: 'Хелоуин 2026' }).getByRole('button', { name: 'Промени' }).click();
    await form.getByRole('button', { name: /^Премахни групата/ }).click();
    await form.getByRole('button', { name: 'Запази промените' }).click();
    await expect(form.getByRole('alert')).toHaveText('Не е запазено: менюто на включена вечер не може да е празно. Добави ред или избери нещо от менюто на бара.');
    expect((await privateBackend.callAsAdmin({ path: '/admin/special-nights' }))[0].menu.ownGroups, 'as it was').toHaveLength(1);
  });
});

test('the home page is the same while a night is on, and never asks for it', async ({ page, privateBackend }) => {
  const home = H.page('bg', 'home');
  await H.openPage(page, home.path, { backend: privateBackend.url });
  await H.waitUntilFilled(page);
  const before = await readAloud(page);
  const night = await addHalloween(privateBackend);
  // the home page lists every signature cocktail: the Negroni added with the night is a classic, so it doesn't change
  await switchOn({ backend: privateBackend, night });

  const asked = [];
  page.on('request', r => { if (r.url().includes('/public/special-night')) asked.push(r.url()); });
  await page.reload();
  await H.waitUntilFilled(page);

  expect(await readAloud(page)).toEqual(before);
  expect(asked).toEqual([]);
});
