// #41 The signature cocktails come from the backend. On the menu: the cards, the base-spirit chips and their counts,
// and the heading's count and prices. On the home page: the story's count, the carousel (the featured ones), and the
// index (all of them) with its count. A cocktail with no photo, or whose photo doesn't load, shows a stand-in in the
// photo's place. And the admin panel's Cocktails section, where the bar's staff add, change, reorder, hide, feature
// and delete them, and upload their photos. Both languages on the public pages; the panel speaks Bulgarian only.
//
// The pages read GET /public/cocktails. A test that needs other cocktails than the seed's either changes the shared
// backend's answer on its way to the page (as the backend would answer once the admin had changed them so), or, where
// the admin panel does the changing, runs against a backend of its own (the privateBackend fixture, tests/backend.js).
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, sharedBackendUrl, closedBackendUrl } = require('./backend');
const H = require('./helpers');

const REPO = path.resolve(__dirname, '..');

const T = {
  bg: {
    sig: '13 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.', filter: 'По основа',
    carousel: 'Авторски коктейли', of: 'от', index: 'Всички 13 авторски', story: 'История',
    storyNoCount: 'Днес сме коктейл бар с авторски коктейли и девиз, който пишем и до днес:',
    homeUnavailable: 'Коктейлите не са достъпни в момента. Маса запазваш на +359 899 666 633.',
    menuUnavailable: 'Тази част от менюто не е достъпна в момента. Маса запазваш на +359 899 666 633.',
    euros: cents => `${cents / 100} €`
  },
  en: {
    sig: '13 cocktails, €6 to €12. Pick by the spirit you drink.', filter: 'By base spirit',
    carousel: 'Signature cocktails', of: 'of', index: 'All 13 of our own', story: 'Our story',
    storyNoCount: 'Today we’re a cocktail bar with cocktails of our own and a motto we still write on everything:',
    homeUnavailable: 'The cocktails aren’t available right now. Book a table on +359 899 666 633.',
    menuUnavailable: 'This part of the menu isn’t available right now. Book a table on +359 899 666 633.',
    euros: cents => `€${cents / 100}`
  }
};
const PHONE = '+359 899 666 633';

/** What the shared backend lists for guests: the seed's thirteen, in the bar's order. */
const listed = async request => (await request.get(`${sharedBackendUrl()}/public/cocktails`)).json();

/**
 * The page gets the shared backend's cocktails changed by `change` (the list in, the list the page gets out), as the
 * backend would answer once the admin had changed them so.
 */
const cocktailsChangedTo = ({ page, change }) => page.route(`${sharedBackendUrl()}/public/cocktails`, async route => {
  const res = await route.fetch();
  await route.fulfill({ response: res, json: change(await res.json()) });
});

const menuSection = page => page.locator('#cocktails');
const filter = ({ page, lang }) => page.getByRole('group', { name: T[lang].filter });
const carousel = ({ page, lang }) => page.getByRole('region', { name: T[lang].carousel });
const homeIndex = page => page.locator('#index');
const photoOf = cocktail => `${sharedBackendUrl()}/${cocktail.photo.path}`;

/** The average colour of a small square of the screen around (x, y), read back through a canvas. */
async function colourAt({ page, x, y, r = 2 }) {
  const png = await page.screenshot({ clip: { x: Math.round(x) - r, y: Math.round(y) - r, width: 2 * r, height: 2 * r } });
  return page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
    return sum.map(s => Math.round(s / (d.length / 4)));
  }, png.toString('base64'));
}

/**
 * The light a stand-in (an element handle) adds at a point of its own box (fractions of its width and height): the
 * colour there with it, without it, and the difference.
 */
async function standInLight({ page, standIn, at: [fx, fy] }) {
  await standIn.scrollIntoViewIfNeeded();
  const b = await standIn.boundingBox();
  const x = b.x + b.width * fx, y = b.y + b.height * fy;
  const lit = await colourAt({ page, x, y });
  await standIn.evaluate(el => { el.style.visibility = 'hidden'; });
  const dark = await colourAt({ page, x, y });
  await standIn.evaluate(el => { el.style.visibility = ''; });
  return { lit, dark, added: lit.map((v, i) => v - dark[i]) };
}

// the drink colour tokens of the two cocktails the stand-in tests use, as [r, g, b]
const GARDEN = [169, 209, 59];   // --d-garden: Tarator
const CURACAO = [47, 164, 240];  // --d-curacao: Blue's'our
/** `added` light is in the hue of `drink`: its strongest channel is the drink's strongest, its weakest the drink's weakest. */
const inHueOf = ({ added, drink }) => {
  const order = c => [0, 1, 2].sort((a, b) => c[b] - c[a]);
  return order(added)[0] === order(drink)[0] && order(added)[2] === order(drink)[2];
};

test.describe('the menu', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');

    test(`${menu.name}: a card per cocktail the backend lists, in its order, each with the backend's photo, sized from it`, async ({ page, request }) => {
      const cocktails = await listed(request);
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const cards = page.getByRole('region', { name: T[lang].sig }).getByRole('article');
      await expect(cards).toHaveCount(cocktails.length);
      for (const [i, c] of cocktails.entries()) {
        const card = cards.nth(i);
        await expect(card.getByRole('heading', { level: 3 })).toHaveText(c.name);
        await expect(card).toContainText(c.ingredients[lang]);
        await expect(card).toContainText(`${c.volumeMl} ml`);
        await expect(card).toContainText(T[lang].euros(c.price));
        const img = card.getByRole('img');
        await expect(img).toHaveAccessibleName(c.photo.alt[lang]);
        await expect(img).toHaveAttribute('src', photoOf(c));
        await expect(img).toHaveAttribute('width', String(c.photo.width));
        await expect(img).toHaveAttribute('height', String(c.photo.height));
      }
    });

    test(`${menu.name}: the heading's count and prices, and the chips and their counts, follow the cocktails listed; a chip with none is gone`, async ({ page }) => {
      // the vodka cocktails and Better Taste (the one at 12 €, the one on cognac) are no longer listed
      await cocktailsChangedTo({ page, change: all => all.filter(c => c.baseSpirit !== 'vodka' && c.slug !== 'better') });
      await H.openPage(page, menu.path);
      const heading = { bg: '9 коктейла от 6 до 8 €. Избери по алкохола, който пиеш.', en: '9 cocktails, €6 to €8. Pick by the spirit you drink.' }[lang];
      const section = page.getByRole('region', { name: heading });
      await expect(section.getByRole('article')).toHaveCount(9);
      await expect(filter({ page, lang }).getByRole('button')).toHaveText({
        bg: ['Всички 9', 'Уиски 2', 'Ром 2', 'Текила 2', 'Джин 2', 'Соджу 1'],
        en: ['All 9', 'Whiskey 2', 'Rum 2', 'Tequila 2', 'Gin 2', 'Soju 1']
      }[lang]);
      await filter({ page, lang }).getByRole('button', { name: { bg: 'Ром 2', en: 'Rum 2' }[lang] }).click();
      await expect(section.getByRole('heading', { level: 3 })).toHaveText(['Blue’s’our', 'Kiss Me']);
    });

    test(`${menu.name}: with one price for all, the heading gives that one price`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: all => all.filter(c => c.price === 800) });
      await H.openPage(page, menu.path);
      const heading = { bg: '6 коктейла по 8 €. Избери по алкохола, който пиеш.', en: '6 cocktails, €8 each. Pick by the spirit you drink.' }[lang];
      await expect(page.getByRole('region', { name: heading }).getByRole('article')).toHaveCount(6);
    });

    test(`${menu.name}: with one cocktail, the heading says one and its price`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: all => all.filter(c => c.slug === 'tarator') });
      await H.openPage(page, menu.path);
      const heading = { bg: '1 коктейл за 10 €. Избери по алкохола, който пиеш.', en: '1 cocktail, €10. Pick by the spirit you drink.' }[lang];
      await expect(page.getByRole('region', { name: heading }).getByRole('article')).toHaveCount(1);
    });

    test(`${menu.name}: every base spirit the backend allows has its chip, and every accent colour its drink colour`, async ({ page }) => {
      const { BASE_SPIRITS } = require('../backend/src/domain/cocktails/base-spirit.ts');
      const { ACCENT_COLOURS } = require('../backend/src/domain/cocktails/accent-colour.ts');
      // the thirteen, each on a spirit and in a colour of the backend's lists in turn, so every one of both is used
      await cocktailsChangedTo({ page, change: all => all.map((c, i) => ({ ...c, baseSpirit: BASE_SPIRITS[i % BASE_SPIRITS.length], accentColour: ACCENT_COLOURS[i % ACCENT_COLOURS.length] })) });
      await H.openPage(page, menu.path);
      await H.waitUntilFilled(page);
      const LABELS = {
        bg: { vodka: 'Водка', whiskey: 'Уиски', rum: 'Ром', tequila: 'Текила', gin: 'Джин', cognac: 'Коняк', soju: 'Соджу' },
        en: { vodka: 'Vodka', whiskey: 'Whiskey', rum: 'Rum', tequila: 'Tequila', gin: 'Gin', cognac: 'Cognac', soju: 'Soju' }
      }[lang];
      const chips = filter({ page, lang }).getByRole('button');
      // 13 over 7: the first six twice, soju once
      await expect(chips).toHaveText([`${{ bg: 'Всички', en: 'All' }[lang]} 13`, ...BASE_SPIRITS.map((spirit, i) => `${LABELS[spirit]} ${i < 6 ? 2 : 1}`)]);
      // each card is lit in a colour of the design's own: its drink colour token is there to read
      const drinks = await page.getByRole('region', { name: /^13/ }).getByRole('article')
        .evaluateAll(cards => cards.map(card => getComputedStyle(card).getPropertyValue('--drink').trim()));
      expect(drinks.filter(colour => !colour), 'cards whose drink colour the page doesn\'t know').toEqual([]);
      expect(new Set(drinks).size, 'one colour per accent colour').toBe(ACCENT_COLOURS.length);
    });

    test(`${menu.name}: when the backend can't be reached, the section says so and gives the reservation phone`, async ({ page }) => {
      await H.openPage(page, menu.path, { backend: await closedBackendUrl() });
      await H.waitUntilFilled(menuSection(page), { state: 'unavailable' });
      await expect(menuSection(page).getByText(T[lang].menuUnavailable)).toBeVisible();
      await expect(menuSection(page).getByRole('link', { name: PHONE })).toHaveAttribute('href', 'tel:+359899666633');
      await expect(menuSection(page).getByRole('article')).toHaveCount(0);
      await expect(menuSection(page).getByRole('heading', { level: 2 })).toHaveCount(0);   // its count and prices are data
      await expect(filter({ page, lang })).toBeHidden();
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test('a cocktail whose slug is an id the page already has gets a card all the same, and no id is there twice', async ({ page }) => {
    await cocktailsChangedTo({ page, change: all => all.map(c => (c.slug === 'tarator' ? { ...c, slug: 'shots' } : c)) });
    await H.openPage(page, '/mainmenu/index.html');
    await H.waitUntilFilled(page);
    await expect(page.getByRole('region', { name: T.bg.sig }).getByRole('heading', { name: 'Tarator' })).toBeVisible();
    const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map(el => el.id));
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'ids that are there twice').toEqual([]);
    // the category bar's Shots still lands on the shots
    await page.getByRole('navigation', { name: 'Категории' }).getByRole('link', { name: 'Шотове' }).click();
    await expect(page.locator('#shots')).toHaveAttribute('aria-labelledby', 'shots-h');
  });
});

test.describe('the home page', () => {
  for (const lang of ['bg', 'en']) {
    const home = H.page(lang, 'home');

    test(`${home.name}: the carousel holds the featured cocktails, in the backend's order, each with its photo; the index lists every one; the story and the index count them`, async ({ page, request }) => {
      // Tarator is no longer listed; three of the others are featured
      const featured = ['machree', 'blue', 'fridge'];
      await cocktailsChangedTo({ page, change: all => all.filter(c => c.slug !== 'tarator').map(c => ({ ...c, featured: featured.includes(c.slug) })) });
      const cocktails = (await listed(request)).filter(c => c.slug !== 'tarator');
      await H.openPage(page, home.path);
      await H.waitUntilFilled(page);

      const car = carousel({ page, lang });
      await expect(car.getByRole('group')).toHaveCount(1);   // the one on screen; the others are hidden from assistive tech too
      await expect(car.getByRole('group')).toHaveAccessibleName(`1 ${T[lang].of} 3`);
      const slogans = await car.locator('[role="group"]').evaluateAll(els => els.map(g => g.firstElementChild.textContent));
      expect(slogans).toEqual(featured.map(slug => cocktails.find(c => c.slug === slug).slogan[lang]));
      const glasses = await car.locator('img').evaluateAll(els => els.map(i => [i.getAttribute('src'), i.getAttribute('width'), i.getAttribute('height')]));
      expect(glasses).toEqual(featured.map(slug => cocktails.find(c => c.slug === slug)).map(c => [photoOf(c), String(c.photo.width), String(c.photo.height)]));

      const index = page.getByRole('region', { name: { bg: 'Всички 12 авторски', en: 'All 12 of our own' }[lang] });
      await expect(index.getByRole('listitem')).toHaveCount(12);
      const names = await index.getByRole('listitem').evaluateAll(lis => lis.map(li => li.querySelector('a').textContent));
      expect(names).toEqual(cocktails.map(c => c.name));
      await expect(page.getByRole('region', { name: T[lang].story })).toContainText({
        bg: 'Днес сме коктейл бар с 12 авторски коктейла и девиз, който пишем и до днес:',
        en: 'Today we’re a cocktail bar with 12 cocktails of our own and a motto we still write on everything:'
      }[lang]);
    });

    test(`${home.name}: with no featured cocktail the carousel is gone; the index still lists them`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: all => all.map(c => ({ ...c, featured: false })) });
      await H.openPage(page, home.path);
      await H.waitUntilFilled(page);
      await expect(carousel({ page, lang })).toBeHidden();
      await expect(page.getByRole('region', { name: T[lang].index }).getByRole('listitem')).toHaveCount(13);
    });

    test(`${home.name}: the text before the first comma is bold in the index, and on a slide that gives the ingredients; Tarator's slide, which says more, is plain`, async ({ page, request }) => {
      const cocktails = await listed(request);
      await H.openPage(page, home.path);
      await H.waitUntilFilled(page);
      // what is drawn bold in a line, and what is not
      const weights = loc => loc.evaluate(el => {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = { bold: '', plain: '' };
        while (w.nextNode()) out[+getComputedStyle(w.currentNode.parentElement).fontWeight >= 500 ? 'bold' : 'plain'] += w.currentNode.data;
        return out;
      });
      const split = text => ({ bold: text.split(',')[0], plain: text.slice(text.split(',')[0].length) });
      const rows = page.getByRole('region', { name: T[lang].index }).getByRole('listitem');
      for (const [i, c] of cocktails.entries()) {
        expect(await weights(rows.nth(i).getByText(c.ingredients[lang], { exact: true })), c.name).toEqual(split(c.ingredients[lang]));
      }
      const ledes = carousel({ page, lang }).locator('[role="group"] > :nth-child(2)');
      for (const [i, c] of cocktails.entries()) {
        await expect(ledes.nth(i)).toHaveText(c.description[lang]);
        // twelve slides give the ingredients, the base spirit first; Tarator's says more ("Нашият е в чаша: водка, …")
        // and has nothing bold, as before the cocktails came from the backend
        const drawn = c.slug === 'tarator' ? { bold: '', plain: c.description[lang] } : split(c.description[lang]);
        expect(await weights(ledes.nth(i)), c.name).toEqual(drawn);
      }
    });

    test(`${home.name}: when the backend can't be reached, the carousel says so and gives the reservation phone; the index waits unseen and the story counts nothing`, async ({ page }) => {
      await H.openPage(page, home.path, { backend: await closedBackendUrl() });
      const car = carousel({ page, lang });
      await H.waitUntilFilled(car, { state: 'unavailable' });
      await expect(car.getByText(T[lang].homeUnavailable)).toBeVisible();
      await expect(car.getByRole('link', { name: PHONE })).toHaveAttribute('href', 'tel:+359899666633');
      await expect(car.getByRole('button')).toHaveCount(0);
      await expect(homeIndex(page)).toBeHidden();
      await expect(page.getByRole('region', { name: T[lang].story }).getByText(T[lang].storyNoCount, { exact: true })).toBeVisible();
      await H.expectNoSeriousA11yViolations(page);
    });
  }
});

// (without JavaScript: tests/10-drinks.spec.js and tests/12-menu.spec.js check the same notes)

test('no cocktail is left in the pages\' HTML, and the old cocktail images are gone (the hero glass stays)', async ({ request }) => {
  const cocktails = await listed(request);
  const words = cocktails.flatMap(c => [c.name, c.slogan.bg, c.slogan.en, c.description.bg, c.description.en, c.ingredients.bg, c.ingredients.en]);
  for (const p of H.PAGES) {
    const html = await (await request.get(p.path)).text();
    const body = html.slice(html.indexOf('<body'));
    expect(words.filter(w => body.includes(w)), `${p.name}: cocktail text in the HTML`).toEqual([]);
    expect(body.match(/assets\/img\/cocktails\/[^"']+/g), `${p.name}: cocktail images in the HTML`).toEqual(p.kind === 'home' ? ['assets/img/cocktails/blue.webp'] : null);
  }
  expect(fs.readdirSync(path.join(REPO, 'assets', 'img', 'cocktails'))).toEqual(['blue.webp']);
});

test.describe('the stand-in, where a cocktail has no photo or its photo doesn\'t load', () => {
  // Tarator has no photo; Blue's'our's is gone from the backend's photos folder, so it doesn't load
  const withoutPhotos = all => all.map(c => {
    if (c.slug === 'tarator') return { ...c, photo: null };
    if (c.slug === 'blue') return { ...c, photo: { ...c.photo, path: 'photos/no-such-photo.webp' } };
    return c;
  });

  /** The arch a glass or its stand-in stands in front of (a locator): its well's frame, the ::before, as drawn. */
  const archBehind = glass => glass.evaluate(el => {
    const s = getComputedStyle(el.parentElement, '::before');
    return { display: s.display, content: s.content, visibility: s.visibility, opacity: s.opacity, inset: [s.top, s.right, s.bottom, s.left],
      border: [s.borderTopStyle, s.borderTopWidth], radius: s.borderTopLeftRadius };
  });

  for (const lang of ['bg', 'en']) {
    test(`${H.page(lang, 'menu').name}: the card shows its drink's colour where the glass would stand, named for the drink; the arch stays`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withoutPhotos });
      await H.openPage(page, H.page(lang, 'menu').path);
      await H.waitUntilFilled(page);
      const cards = page.getByRole('region', { name: T[lang].sig }).getByRole('article');
      // the arch behind a photo, as on every card today
      const arch = await archBehind(cards.filter({ has: page.getByRole('heading', { name: 'Machree', exact: true }) }).locator('img'));
      expect(arch.content, 'an arch behind the photo').not.toBe('none');
      for (const [slug, name, alt, drink] of [
        ['tarator', 'Tarator', 'Tarator', GARDEN],
        ['blue', 'Blue’s’our', { bg: 'Blue’s’our: ром, блу кюрасао, лимон, битер от лайка', en: 'Blue’s’our: rum, blue curaçao, lemon, chamomile bitters' }[lang], CURACAO]
      ]) {
        const card = cards.filter({ has: page.getByRole('heading', { name, exact: true }) });
        await card.scrollIntoViewIfNeeded();
        // no picture that fails: a stand-in, named as the photo would be, in the photo's place
        const standIn = card.getByRole('img', { name: alt, exact: true });
        await expect(standIn, slug).toBeVisible();
        await expect(card.locator('img')).toHaveCount(0);
        const [well, box] = await Promise.all([standIn.evaluate(el => el.parentElement.getBoundingClientRect().width), standIn.boundingBox()]);
        expect(Math.abs(box.width - well), `${slug}: as wide as the photo's place`).toBeLessThan(1);
        expect(Math.abs(box.height - box.width), `${slug}: square, as the photo's place is`).toBeLessThan(1);
        expect(await archBehind(standIn), `${slug}: the arch, as behind a photo`).toEqual(arch);
        // it lights the place where the drink would be in the glass, in the drink's colour
        const light = await standInLight({ page, standIn: await standIn.elementHandle(), at: [0.5, 0.42] });
        expect(Math.max(...light.added), `${slug}: light added (${light.lit} over ${light.dark})`).toBeGreaterThan(25);
        expect(inHueOf({ added: light.added, drink }), `${slug}: in the drink's colour (${light.added})`).toBe(true);
      }
      await H.expectNoSeriousA11yViolations(page);
    });

    test(`${H.page(lang, 'home').name} · desktop: pointing at the row, the preview shows the drink's colour, with no backlight behind it`, async ({ page }) => {
      await cocktailsChangedTo({ page, change: withoutPhotos });
      await H.openPage(page, H.page(lang, 'home').path);
      await H.waitUntilFilled(page);
      const index = page.getByRole('region', { name: T[lang].index });
      const preview = index.locator('.v2-prev');
      for (const [name, drink] of [['Tarator', GARDEN], ['Blue’s’our', CURACAO]]) {
        const row = index.getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) });
        await row.hover();
        await expect.poll(() => preview.evaluate(p => [...p.querySelectorAll('img')].filter(i => getComputedStyle(i).opacity !== '0').length), name).toBe(0);
        await page.waitForTimeout(500);   // the swap's fade
        // the preview's one shown child is the stand-in, and takes the preview's whole square
        const shown = await preview.evaluateHandle(p => [...p.children].find(el => getComputedStyle(el).opacity === '1'));
        const light = await standInLight({ page, standIn: shown, at: [0.5, 0.42] });
        expect(Math.max(...light.added), `${name}: light added (${light.lit} over ${light.dark})`).toBeGreaterThan(25);
        expect(inHueOf({ added: light.added, drink }), `${name}: in the drink's colour (${light.added})`).toBe(true);
        // below the drink, where the backlight would glow, the room stays black
        const b = await preview.boundingBox();
        expect(Math.max(...await colourAt({ page, x: b.x + b.width / 2, y: b.y + b.height * 0.72 })), `${name}: no backlight`).toBeLessThan(12);
      }
      // a cocktail with its photo keeps the backlight
      await index.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Machree', exact: true }) }).hover();
      await page.waitForTimeout(500);
      const b = await preview.boundingBox();
      expect(Math.max(...await colourAt({ page, x: b.x + b.width * 0.35, y: b.y + b.height * 0.7 })), 'Machree: the backlight').toBeGreaterThan(12);
    });

    test(`${H.page(lang, 'home').name}: a featured cocktail whose photo doesn't load shows the drink's colour in the carousel, in the glass's place, with no backlight behind it`, async ({ page }) => {
      // Blue's'our, whose photo doesn't load, is the one featured
      await cocktailsChangedTo({ page, change: all => withoutPhotos(all).map(c => ({ ...c, featured: c.slug === 'blue' })) });
      await H.openPage(page, H.page(lang, 'home').path);
      await H.waitUntilFilled(page);
      // the glasses are decoration, hidden from assistive tech: the one captioned with its name
      const glass = carousel({ page, lang }).locator('figure', { hasText: 'Blue’s’our' });
      await glass.scrollIntoViewIfNeeded();
      await expect(glass.locator('img')).toHaveCount(0);
      const standIn = await glass.evaluateHandle(figure => figure.firstElementChild);
      const [place, box] = await Promise.all([glass.boundingBox(), standIn.boundingBox()]);
      const off = Math.max(...['x', 'y', 'width', 'height'].map(side => Math.abs(box[side] - place[side])));
      expect(off, 'the glass\'s whole square').toBeLessThan(1);
      const light = await standInLight({ page, standIn, at: [0.5, 0.42] });
      expect(Math.max(...light.added), `light added (${light.lit} over ${light.dark})`).toBeGreaterThan(25);
      expect(inHueOf({ added: light.added, drink: CURACAO }), `in the drink's colour (${light.added})`).toBe(true);
      // below the drink, where the backlight would glow, the room stays black
      expect(Math.max(...await colourAt({ page, x: place.x + place.width / 2, y: place.y + place.height * 0.72 })), 'no backlight').toBeLessThan(12);
    });

    test(`${H.page(lang, 'home').name} · phone: the row's thumbnail shows the drink's colour, without the photo's halo`, async ({ page }) => {
      await page.setViewportSize(H.VIEWPORTS.phone);
      await cocktailsChangedTo({ page, change: withoutPhotos });
      await H.openPage(page, H.page(lang, 'home').path);
      await H.waitUntilFilled(page);
      const rows = page.getByRole('region', { name: T[lang].index }).getByRole('listitem');
      for (const [name, drink] of [['Tarator', GARDEN], ['Blue’s’our', CURACAO]]) {
        const row = rows.filter({ has: page.getByRole('link', { name, exact: true }) });
        await row.scrollIntoViewIfNeeded();
        await expect(row.locator('img'), name).toHaveCount(0);
        // the thumbnail: the row's one part with no words, before the name
        const standIn = await row.evaluateHandle(li => [...li.children].find(el => el.tagName !== 'A' && !el.textContent));
        const thumb = await standIn.boundingBox();
        expect([Math.round(thumb.width), Math.round(thumb.height)], `${name}: the thumbnail's place`).toEqual([52, 52]);
        const light = await standInLight({ page, standIn, at: [0.5, 0.4] });
        expect(Math.max(...light.added), `${name}: light added (${light.lit} over ${light.dark})`).toBeGreaterThan(25);
        expect(inHueOf({ added: light.added, drink }), `${name}: in the drink's colour (${light.added})`).toBe(true);
        // no halo around it: just outside its left edge the room stays black
        expect(Math.max(...await colourAt({ page, x: thumb.x - 7, y: thumb.y + thumb.height / 2 })), `${name}: no halo`).toBeLessThan(12);
      }
      // a thumbnail with its photo keeps its halo
      const machree = rows.filter({ has: page.getByRole('link', { name: 'Machree', exact: true }) });
      const img = machree.locator('img');
      await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
      const t = await img.boundingBox();
      expect(Math.max(...await colourAt({ page, x: t.x - 7, y: t.y + t.height / 2 })), 'Machree: the halo').toBeGreaterThan(12);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The admin panel's Cocktails section. Every test changes content, so each runs against a backend of its own.

const ADMIN = '/admin/';
/** A photo to upload: the site's own hero glass, a WebP of 560 × 566 on black. */
const PHOTO = path.join(REPO, 'assets', 'img', 'cocktails', 'blue.webp');

const section = page => page.getByRole('region', { name: 'Коктейли' });
const form = page => section(page).getByRole('form', { name: /коктейл/ });
const list = page => section(page).getByRole('list', { name: /^Всички коктейли/ });
const row = ({ page, name }) => list(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });

/** Sign in to the panel on `backend`'s data and open its Cocktails section. */
async function openCocktails({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Коктейли', exact: true }).click();
  await expect(list(page).getByRole('listitem')).not.toHaveCount(0);
}

/** Open the cocktail called `name` in the form, to change it. */
async function edit({ page, name }) {
  await row({ page, name }).getByRole('button', { name: 'Промени' }).click();
  await expect(form(page)).toHaveAccessibleName('Промяна на коктейл');
}

/** Fill in what a new cocktail needs, for one called `name`: no photo, off the home page. */
async function fillNewCocktail({ page, name }) {
  const f = form(page);
  await expect(f).toHaveAccessibleName('Нов коктейл');
  await f.getByLabel('Име').fill(name);
  await f.getByLabel('Слоган на български').fill('Горчиво, но бяло.');
  await f.getByLabel('Слоган на английски').fill('Bitter, but white.');
  await f.getByLabel('Описание на български').fill('джин, бял вермут, сузе');
  await f.getByLabel('Описание на английски').fill('gin, white vermouth, Suze');
  await f.getByLabel('Съставки на български').fill('джин, бял вермут, сузе');
  await f.getByLabel('Съставки на английски').fill('gin, white vermouth, Suze');
  await f.getByLabel('Основа').selectOption({ label: 'Джин' });
  await f.getByLabel('Цвят').selectOption({ label: 'Шампанско' });
  await f.getByLabel('Обем, ml').fill('150');
  await f.getByLabel('Цена, €').fill('9,50');
}

/** Every cocktail, as the backend has it for the admin: in the bar's order, hidden ones too. */
const stored = backend => backend.callAsAdmin({ path: '/admin/cocktails' });
const storedOne = async ({ backend, slug }) => (await stored(backend)).find(c => c.slug === slug);
/** What PUT /admin/cocktails/:id takes, from a cocktail as the backend lists it, with `changes`. */
const bodyOf = ({ cocktail: { id, photo, ...details }, changes = {} }) => ({ ...details, ...changes });
/** Each cocktail's position and name, as the backend has them, in the bar's order. */
const storedOrder = async backend => (await stored(backend)).map(c => [c.position, c.name]);
/** What storedOrder() gives when the cocktails called `names` stand in that order, each in a place of its own. */
const placed = names => names.map((name, i) => [i + 1, name]);
// the seed's thirteen, in the bar's order
const SEED_ORDER = ['Tarator', 'Machree', 'Mucho Bien', 'Blue’s’our', 'Tropilita', 'Better Taste', 'Soju Spritz', 'Eden Garden', 'Spraoi',
  'French 69', 'Kiss Me', 'Cherry Lady', 'Fridge Cigarette'];

test.describe('the admin panel: Cocktails', () => {
  test('an admin hides a cocktail and features another; the menu, its chips\' counts, its heading and the carousel follow', async ({ page, privateBackend }) => {
    // Spraoi is off the home page to begin with
    const spraoi = await storedOne({ backend: privateBackend, slug: 'spraoi' });
    await privateBackend.callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${spraoi.id}`, body: bodyOf({ cocktail: spraoi, changes: { featured: false } }) });

    await openCocktails({ page, backend: privateBackend });
    // the list: every one, in the bar's order
    await expect(list(page).getByRole('listitem')).toHaveCount(13);
    await edit({ page, name: 'Better Taste' });
    await form(page).getByLabel('Скрит от сайта').check();
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    await expect(row({ page, name: 'Better Taste' })).toContainText('скрит');
    await edit({ page, name: 'Spraoi' });
    await form(page).getByLabel('В началната страница').check();
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();

    // the menu: Better Taste (the one at 12 €, the one on cognac) is gone
    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url });
    const menu = page.getByRole('region', { name: '12 коктейла от 6 до 10 €. Избери по алкохола, който пиеш.' });
    await expect(menu.getByRole('heading', { level: 3 })).toHaveText(['Tarator', 'Machree', 'Mucho Bien', 'Blue’s’our', 'Tropilita', 'Soju Spritz',
      'Eden Garden', 'Spraoi', 'French 69', 'Kiss Me', 'Cherry Lady', 'Fridge Cigarette']);
    await expect(page.getByRole('group', { name: 'По основа' }).getByRole('button'))
      .toHaveText(['Всички 12', 'Водка 3', 'Уиски 2', 'Ром 2', 'Текила 2', 'Джин 2', 'Соджу 1']);
    // the carousel: Better Taste is gone with it, Spraoi is back
    await H.openPage(page, '/index.html', { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    const car = carousel({ page, lang: 'bg' });
    await expect(car.getByRole('group')).toHaveAccessibleName('1 от 12');
    const slogans = await car.locator('[role="group"]').evaluateAll(els => els.map(g => g.firstElementChild.textContent));
    expect(slogans).toContain('Уиски, което не се взема на сериозно.');
    expect(slogans).not.toContain('Коняк и мед, с балсамико за кураж.');
  });

  test('an admin adds a cocktail with its photo, and on the home page, in one Save; it is in the carousel with that photo', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    const f = form(page);
    await expect(f).toHaveAccessibleName('Нов коктейл');
    await f.getByLabel('Име').fill('Negroni Bianco');
    await expect(f.getByLabel('Адрес в менюто'), 'filled in from the name').toHaveValue('negroni-bianco');
    await f.getByLabel('Слоган на български').fill('Горчиво, но бяло.');
    await f.getByLabel('Слоган на английски').fill('Bitter, but white.');
    await f.getByLabel('Описание на български').fill('джин, бял вермут, сузе');
    await f.getByLabel('Описание на английски').fill('gin, white vermouth, Suze');
    await f.getByLabel('Съставки на български').fill('джин, бял вермут, сузе');
    await f.getByLabel('Съставки на английски').fill('gin, white vermouth, Suze');
    await f.getByLabel('Основа').selectOption({ label: 'Джин' });
    await f.getByLabel('Цвят').selectOption({ label: 'Шампанско' });
    await f.getByLabel('Обем, ml').fill('150');
    await f.getByLabel('Цена, €').fill('9,50');
    await f.getByLabel('Снимка', { exact: true }).setInputFiles(PHOTO);
    // the photo as the site shows it: on black, its edges faded
    await expect(f.getByRole('img', { name: 'Снимката, както я показва сайтът' })).toBeVisible();
    await f.getByLabel('Описание на снимката на български').fill('Negroni Bianco: джин, бял вермут, сузе');
    await f.getByLabel('Описание на снимката на английски').fill('Negroni Bianco: gin, white vermouth, Suze');
    await f.getByLabel('В началната страница').check();
    await f.getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(said({ page, text: 'Коктейлът е добавен.' })).toBeVisible();
    await expect(form(page)).toHaveAccessibleName('Нов коктейл');   // the form is ready for the next one

    const added = await storedOne({ backend: privateBackend, slug: 'negroni-bianco' });
    expect(added).toMatchObject({ name: 'Negroni Bianco', baseSpirit: 'gin', accentColour: 'champagne', volumeMl: 150, price: 950,
      featured: true, hidden: false, position: 14, photo: { width: 560, height: 566, alt: { en: 'Negroni Bianco: gin, white vermouth, Suze' } } });
    await expect(row({ page, name: 'Negroni Bianco' })).toContainText('в началната страница');

    // last in the bar's order, so one step back from the first
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url });
    const car = carousel({ page, lang: 'en' });
    await H.waitUntilFilled(car);
    await car.scrollIntoViewIfNeeded();
    await car.getByRole('button', { name: 'Previous cocktail' }).click();
    await expect(car.getByRole('group')).toHaveAccessibleName('14 of 14');
    await expect(car.getByText('Bitter, but white.')).toBeVisible();
    const glass = car.locator('img').last();
    await expect(glass).toHaveAttribute('src', `${privateBackend.url}/${added.photo.path}`);
    await expect.poll(() => glass.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
  });

  test('changing only the photo\'s description keeps the photo, and the menu names it so', async ({ page, privateBackend }) => {
    const before = (await storedOne({ backend: privateBackend, slug: 'tarator' })).photo;
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Tarator' });
    await expect(form(page).getByLabel('Описание на снимката на български')).toHaveValue(before.alt.bg);
    await form(page).getByLabel('Описание на снимката на български').fill('Tarator: зелена чаша с краставица и копър');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    expect((await storedOne({ backend: privateBackend, slug: 'tarator' })).photo, 'the same photo, newly described')
      .toEqual({ ...before, alt: { ...before.alt, bg: 'Tarator: зелена чаша с краставица и копър' } });

    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url });
    await expect(page.locator('#tarator').getByRole('img')).toHaveAccessibleName('Tarator: зелена чаша с краставица и копър');
  });

  test('a new cocktail whose photo the backend refuses is added all the same, off the home page; a second Save finishes it, and adds nothing twice', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await fillNewCocktail({ page, name: 'Negroni Bianco' });
    const f = form(page);
    // a file named as a photo, which is no photo
    await f.getByLabel('Снимка', { exact: true }).setInputFiles({ name: 'negroni.webp', mimeType: 'image/webp', buffer: Buffer.from('not a photo') });
    await f.getByLabel('Описание на снимката на български').fill('Negroni Bianco: джин, бял вермут, сузе');
    await f.getByLabel('Описание на снимката на английски').fill('Negroni Bianco: gin, white vermouth, Suze');
    await f.getByLabel('В началната страница').check();
    await f.getByRole('button', { name: 'Добави коктейл' }).click();

    await expect(f.getByLabel('Снимка', { exact: true })).toHaveAccessibleDescription(/Снимката трябва да е JPEG, PNG или WebP\.$/);
    await expect(f.getByRole('alert')).toHaveText('Коктейлът е добавен, но не всичко е запазено: поправи отбелязаното и запази пак.');
    await expect(f, 'the form changes the one added now').toHaveAccessibleName('Промяна на коктейл');
    await expect(row({ page, name: 'Negroni Bianco' })).toContainText('без снимка');
    expect((await stored(privateBackend)).filter(c => c.slug === 'negroni-bianco')).toMatchObject([{ featured: false, photo: null }]);

    await f.getByLabel('Снимка', { exact: true }).setInputFiles(PHOTO);
    await f.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    const all = await stored(privateBackend);
    expect(all, 'the seed\'s thirteen and the one added').toHaveLength(14);
    expect(all.filter(c => c.slug === 'negroni-bianco')).toMatchObject([{ featured: true, position: 14, photo: { width: 560, height: 566 } }]);
  });

  test('changing a cocktail: when its new photo is saved but the rest isn\'t, the panel says the photo is saved; a second Save finishes without sending it again', async ({ page, privateBackend }) => {
    const before = await storedOne({ backend: privateBackend, slug: 'machree' });
    const uploads = [];
    page.on('request', r => { if (r.method() === 'PUT' && r.url().endsWith('/photo')) uploads.push(r.url()); });
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Machree' });
    // the photo goes through; the cocktail's own details find no backend
    const details = `${privateBackend.url}/admin/cocktails/${before.id}`;
    await page.route(details, route => route.abort('connectionrefused'));
    await form(page).getByLabel('Цена, €').fill('9');
    await form(page).getByLabel('Снимка', { exact: true }).setInputFiles(PHOTO);
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(form(page).getByRole('alert')).toHaveText('Снимката е запазена, но останалото не е: няма връзка със сървъра. Провери интернета и опитай пак.');
    const between = await storedOne({ backend: privateBackend, slug: 'machree' });
    expect(between.photo.path, 'the new photo').not.toBe(before.photo.path);
    expect(between.price, 'the price as it was').toBe(before.price);

    await page.unroute(details);
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    expect(await storedOne({ backend: privateBackend, slug: 'machree' })).toMatchObject({ price: 900, photo: between.photo });
    expect(uploads, 'the photo, sent once').toHaveLength(1);
  });

  test('when the others can\'t make room for a place typed, the panel says the cocktail is saved but the order isn\'t; a second Save finishes it', async ({ page, privateBackend }) => {
    const machree = await storedOne({ backend: privateBackend, slug: 'machree' });
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Fridge Cigarette' });
    await form(page).getByLabel('Място в реда').fill('2');
    // Machree, in the place typed, can't be moved on
    const machreeDetails = `${privateBackend.url}/admin/cocktails/${machree.id}`;
    await page.route(machreeDetails, route => route.abort('connectionrefused'));
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(form(page).getByRole('alert')).toHaveText('Коктейлът е запазен, но редът не е: няма връзка със сървъра. Провери интернета и опитай пак.');

    await page.unroute(machreeDetails);
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    expect(await storedOrder(privateBackend)).toEqual(placed(['Tarator', 'Fridge Cigarette', ...SEED_ORDER.slice(1, -1)]));
  });

  test('a photo upload has a minute to get through, as from a slow phone; with no answer by then, the panel says it can\'t tell whether it was saved', async ({ page, privateBackend }) => {
    // the page's clock, stopped, so the test moves it on itself instead of waiting
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Tarator' });
    // the photo is on its way, and no answer comes
    await page.route(`${privateBackend.url}/admin/cocktails/*/photo`, () => { /* never answers */ });
    const uploading = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/photo'));
    await form(page).getByLabel('Снимка', { exact: true }).setInputFiles(PHOTO);
    const saveButton = form(page).getByRole('button', { name: 'Запази промените' });
    await saveButton.click();
    await uploading;
    await page.clock.runFor(59_900);
    await expect(saveButton, 'still sending').toBeDisabled();
    await expect(form(page).getByRole('alert'), 'nothing said yet').toBeHidden();
    await page.clock.runFor(100);
    await expect(form(page).getByRole('alert')).toHaveText('Сървърът не отговори навреме и не е ясно дали е запазено. Провери в списъка по-долу, преди да опиташ пак.');
    await expect(saveButton).toBeEnabled();
  });

  test('removing the photo of a cocktail on the home page shows the backend\'s refusal; off the home page, it goes, and the menu shows the stand-in', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Tarator' });
    await form(page).getByRole('button', { name: 'Махни снимката' }).click();
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await expect(ask).toContainText('Да изтрия ли снимката на „Tarator“?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(form(page).getByRole('alert').filter({ hasText: /снимката не е махната/i })).toHaveText(
      'Снимката не е махната: коктейлът е в началната страница, а там всеки е със снимка. Първо махни отметката „В началната страница“ и запази.');
    expect((await storedOne({ backend: privateBackend, slug: 'tarator' })).photo).not.toBeNull();

    await form(page).getByLabel('В началната страница').uncheck();
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    await edit({ page, name: 'Tarator' });
    await form(page).getByRole('button', { name: 'Махни снимката' }).click();
    await page.getByRole('dialog', { name: 'Изтриване' }).getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Снимката е махната.' })).toBeVisible();
    expect(await storedOne({ backend: privateBackend, slug: 'tarator' })).toMatchObject({ photo: null, featured: false });
    await expect(row({ page, name: 'Tarator' })).toContainText('без снимка');

    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url });
    const card = page.locator('#tarator');
    await expect(card.getByRole('img', { name: 'Tarator', exact: true })).toBeVisible();
    await expect(card.locator('img')).toHaveCount(0);
  });

  test('every base spirit and every accent colour the panel offers saves, and they are the backend\'s', async ({ page, privateBackend }) => {
    const { BASE_SPIRITS } = require('../backend/src/domain/cocktails/base-spirit.ts');
    const { ACCENT_COLOURS } = require('../backend/src/domain/cocktails/accent-colour.ts');
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Machree' });
    const spirits = await form(page).getByLabel('Основа').locator('option').allTextContents();
    const colours = await form(page).getByLabel('Цвят').locator('option').allTextContents();
    const saved = { spirits: [], colours: [] };
    for (let i = 0; i < Math.max(spirits.length, colours.length); i++) {
      await edit({ page, name: 'Machree' });
      await form(page).getByLabel('Основа').selectOption({ label: spirits[i % spirits.length] });
      await form(page).getByLabel('Цвят').selectOption({ label: colours[i % colours.length] });
      await form(page).getByRole('button', { name: 'Запази промените' }).click();
      await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
      const machree = await storedOne({ backend: privateBackend, slug: 'machree' });
      saved.spirits.push(machree.baseSpirit);
      saved.colours.push(machree.accentColour);
    }
    expect(new Set(saved.spirits)).toEqual(new Set(BASE_SPIRITS));
    expect(new Set(saved.colours)).toEqual(new Set(ACCENT_COLOURS));
    expect(spirits).toHaveLength(BASE_SPIRITS.length);
    expect(colours).toHaveLength(ACCENT_COLOURS.length);
  });

  test('the arrows move a cocktail in the bar\'s order, which the menu follows; a deleted one is gone; one with no place given goes last', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await row({ page, name: 'Mucho Bien' }).getByRole('button', { name: 'По-нагоре: „Mucho Bien“' }).click();
    await expect(said({ page, text: 'Редът е запазен.' })).toBeVisible();
    await expect(list(page).getByRole('listitem').nth(1)).toContainText('Mucho Bien');
    // the first can't go up, the last can't go down
    await expect(list(page).getByRole('listitem').first().getByRole('button', { name: /^По-нагоре/ })).toBeDisabled();
    await expect(list(page).getByRole('listitem').last().getByRole('button', { name: /^По-надолу/ })).toBeDisabled();

    await row({ page, name: 'Kiss Me' }).getByRole('button', { name: 'Изтрий' }).click();
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await expect(ask).toContainText('Да изтрия ли „Kiss Me“?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Коктейлът е изтрит.' })).toBeVisible();
    await expect(list(page).getByRole('listitem')).toHaveCount(12);

    // a place left empty is the last one
    await edit({ page, name: 'Tarator' });
    await form(page).getByLabel('Място в реда').fill('');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    await expect(list(page).getByRole('listitem').last()).toContainText('Tarator');

    await H.openPage(page, '/en/mainmenu/index.html', { backend: privateBackend.url });
    await expect(page.getByRole('region', { name: '12 cocktails, €6 to €12. Pick by the spirit you drink.' }).getByRole('heading', { level: 3 }))
      .toHaveText(['Mucho Bien', 'Machree', 'Blue’s’our', 'Tropilita', 'Better Taste', 'Soju Spritz', 'Eden Garden', 'Spraoi',
        'French 69', 'Cherry Lady', 'Fridge Cigarette', 'Tarator']);
  });

  test('a place typed in the form puts the cocktail there, a changed one or a new one, and the others make room: no two share a place', async ({ page, privateBackend }) => {
    expect(await storedOrder(privateBackend), 'the seed').toEqual(placed(SEED_ORDER));
    await openCocktails({ page, backend: privateBackend });
    await edit({ page, name: 'Fridge Cigarette' });
    await expect(form(page).getByLabel('Място в реда')).toHaveValue('13');
    await form(page).getByLabel('Място в реда').fill('2');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    await expect(list(page).getByRole('listitem').nth(1)).toContainText('Fridge Cigarette');
    // a place of its own for each, so the order is the one the admin set, never left to chance
    const order = ['Tarator', 'Fridge Cigarette', ...SEED_ORDER.slice(1, -1)];
    expect(await storedOrder(privateBackend)).toEqual(placed(order));

    await fillNewCocktail({ page, name: 'Negroni Bianco' });
    await form(page).getByLabel('Място в реда').fill('1');
    await form(page).getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(said({ page, text: 'Коктейлът е добавен.' })).toBeVisible();
    await expect(list(page).getByRole('listitem').first()).toContainText('Negroni Bianco');
    expect(await storedOrder(privateBackend)).toEqual(placed(['Negroni Bianco', ...order]));

    await H.openPage(page, '/en/mainmenu/index.html', { backend: privateBackend.url });
    await expect(page.getByRole('region', { name: /^14 cocktails/ }).getByRole('heading', { level: 3 })).toHaveText(['Negroni Bianco', ...order]);
  });

  test('after a delete, the form gives a cocktail its place in the list as shown, and a Save keeps it there', async ({ page, privateBackend }) => {
    await openCocktails({ page, backend: privateBackend });
    await row({ page, name: 'Tarator' }).getByRole('button', { name: 'Изтрий' }).click();
    await page.getByRole('dialog', { name: 'Изтриване' }).getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Коктейлът е изтрит.' })).toBeVisible();
    await expect(list(page).getByRole('listitem')).toHaveCount(12);
    // second in the list now, though the place it was saved with is the third
    await edit({ page, name: 'Mucho Bien' });
    await expect(form(page).getByLabel('Място в реда')).toHaveValue('2');
    await form(page).getByLabel('Цена, €').fill('9');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Коктейлът е запазен.' })).toBeVisible();
    await expect(list(page).getByRole('listitem').nth(1)).toContainText('Mucho Bien');
    expect((await storedOrder(privateBackend)).map(([, name]) => name)).toEqual(SEED_ORDER.slice(1));
  });

  test('at 375 px: what is missing or wrong is named under its field before anything is sent, nothing runs off the side, and the axe scan passes', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openCocktails({ page, backend: privateBackend });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'no sideways scroll').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    const f = form(page);
    await f.getByLabel('Цена, €').fill('осем');
    await f.getByLabel('В началната страница').check();
    await f.getByRole('button', { name: 'Добави коктейл' }).click();
    await expect(f.getByLabel('Име')).toHaveAccessibleDescription(/Напиши името\.$/);   // after the field's own hint
    await expect(f.getByLabel('Име')).toBeFocused();
    await expect(f.getByLabel('Цена, €')).toHaveAccessibleDescription(/Напиши цената в евро, например 8 или 8,50\.$/);
    await expect(f.getByLabel('Слоган на английски')).toHaveAccessibleDescription('Напиши слогана на английски.');
    await expect(f.getByLabel('В началната страница')).toHaveAccessibleDescription(/Само коктейл със снимка/);
    expect(await stored(privateBackend), 'nothing added').toHaveLength(13);
    expect(await fits(), 'no sideways scroll with the errors showing').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    await edit({ page, name: 'Tarator' });
    await expect(f.getByRole('img', { name: 'Снимката, както я показва сайтът' })).toBeVisible();
    expect(await fits(), 'no sideways scroll while changing one').toBe(true);
    await H.expectNoSeriousA11yViolations(page);
  });
});
