// #59 The regular menu on a Special night (#57, slice 2): a switch on the night, «Покажи и редовното меню», ticked in
// its form. While the night is on (or previewed) with the switch on, the menu page shows the night as #49 draws it, and
// under it a heading «Редовно меню» / "Regular menu" and the regular menu drawn as the menu page draws it on a night-less
// day: the signature cards, the base-spirit filter, the classic cocktails, the shots and the spirits' accordions. It is
// the regular menu as it is now, less every cocktail and category the night picks, so a picked cocktail shows once, in
// the night's part, at its Night price. The filter acts on the regular part alone; the happy hour line stays hidden. A
// night with nothing of its own but the switch on may be switched on. With the switch off, the page is as #49 draws it.
//
// Every test switches a night on or previews one, so each runs against a backend of its own (the privateBackend
// fixture, tests/backend.js): on the shared one it would show on every other spec's menu page.
const { test, expect, BANNER_ALT, nightLine: line, switchOn, titlesOn, NEGRONI, idsOf } = require('./backend');
const H = require('./helpers');

/* the admin panel's Special nights section, a night's row in its list, what it says, and the way there; the menu page */
const { nightsSection: section, nightRow: row, nightsSaid: said, openNights, openMenu, catbar, readAloud } = H;

const WORDS = {
  bg: {
    regular: 'Редовно меню', menu: 'Меню', filter: 'По основа', sig: 'Авторски коктейли',
    classics: 'Класически коктейли', scotch: 'Шотландско уиски', potions: 'Отвари',
    nightSig: '1 коктейл за 8 €.', nightClassics: '1 коктейл за 9 €.',
    regularSig: '12 коктейла от 6 до 12 €. Избери по алкохола, който пиеш.', regularClassics: '1 коктейл за 7 €.',
    daiquiri: /^Daiquiri · 120 ml\s*7 €\s*ром, лайм, захар$/,
    chips: ['Всички 13', 'Водка 2', 'Уиски 2', 'Ром 3', 'Текила 2', 'Джин 2', 'Коняк 1', 'Соджу 1'], rum: 'Ром', gin: 'Джин'
  },
  en: {
    regular: 'Regular menu', menu: 'Menu', filter: 'By base spirit', sig: 'Signature cocktails',
    classics: 'Classic cocktails', scotch: 'Scotch whisky', potions: 'Potions',
    nightSig: '1 cocktail, €8.', nightClassics: '1 cocktail, €9.',
    regularSig: '12 cocktails, €6 to €12. Pick by the spirit you drink.', regularClassics: '1 cocktail, €7.',
    daiquiri: /^Daiquiri · 120 ml\s*€7\s*rum, lime, sugar$/,
    chips: ['All 13', 'Vodka 2', 'Whiskey 2', 'Rum 3', 'Tequila 2', 'Gin 2', 'Cognac 1', 'Soju 1'], rum: 'Rum', gin: 'Gin'
  }
};

const HALLOWEEN = {
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: { bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' }
};
/** A Daiquiri, a classic cocktail on rum at 7 €, which no night picks. */
const DAIQUIRI = {
  ...NEGRONI, slug: 'daiquiri', name: 'Daiquiri', ingredients: { bg: 'ром, лайм, захар', en: 'rum, lime, sugar' },
  baseSpirit: 'rum', price: 700, position: 2
};

/**
 * A Negroni and a Daiquiri on the regular menu (the seed has no classic cocktail), and Halloween, added, not switched on:
 * an own group «Отвари» with a line at 8 €; Tarator (signature, vodka) at 8 € for the night, the Negroni (classic, gin)
 * at its own 9 €, and Scotch whisky; the regular menu under them as `showsRegularMenu` says (not sent unless given).
 */
async function addHalloween(backend, { showsRegularMenu } = {}) {
  await backend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: NEGRONI });
  await backend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: DAIQUIRI });
  const ids = await idsOf(backend);
  return backend.addSpecialNight({
    ...HALLOWEEN,
    showsRegularMenu,
    menu: {
      ownGroups: [{ id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: null, items: [line('Вещерска отвара', 'Witch’s brew', 800)] }],
      picks: [
        { kind: 'cocktail', id: ids.Tarator, nightPrice: 800 },
        { kind: 'cocktail', id: ids.Negroni, nightPrice: null },
        { kind: 'category', id: ids['Шотландско уиски'], nightPrice: null }
      ]
    }
  });
}

/* ---- the menu page ---- */
/** The regular menu under the night's own: its region, named by its heading. */
const regularPart = ({ page, lang }) => page.getByRole('main').getByRole('region', { name: WORDS[lang].regular, exact: true });
/** The names on the signature cards in `part`, as shown (a card the filter hides is not). */
const cardNames = part => part.getByRole('article').getByRole('heading', { level: 3 });
/** The ids that are on the page more than once: none, ever. */
const idsTwice = page => page.evaluate(() => {
  const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
});
/** The signature cocktails' names in the backend's order, as GET /public/cocktails gives them, but those left out. */
async function signatureNames({ backend, but = [] }) {
  const cocktails = await (await fetch(`${backend.url}/public/cocktails`)).json();
  return cocktails.filter(c => c.signature && !but.includes(c.name)).map(c => c.name);
}

test.describe('the menu page while a night that shows the regular menu is on', () => {
  for (const lang of ['bg', 'en']) {
    const W = WORDS[lang];
    test(`${H.page(lang, 'menu').name}: the night's own menu, then «${W.regular}» and the regular menu as the menu page draws it, less what the night picks; a picked cocktail once, at its Night price; no happy hour line; no id twice; its chip; the axe scan passes`, async ({ page, privateBackend }) => {
      const night = await addHalloween(privateBackend, { showsRegularMenu: true });
      await switchOn({ backend: privateBackend, night });
      await openMenu({ page, backend: privateBackend, lang });
      const main = page.getByRole('main');

      // the night's own, as ever: its Banner, its title (the page's one h1), its parts
      await expect(main.getByRole('img', { name: BANNER_ALT[lang] })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(HALLOWEEN.title[lang]);
      const scotch = main.getByRole('region', { name: W.scotch, exact: true });
      await expect(scotch.locator('.mrow')).toHaveCount(7);

      // then, under it, the regular menu's heading, in the display face's capitals and not lit (as the night's title),
      // and the regular menu
      const regular = regularPart({ page, lang });
      const heading = regular.getByRole('heading', { level: 2, name: W.regular, exact: true });
      await expect(heading).toBeVisible();
      expect(await heading.evaluate(el => [getComputedStyle(el).textTransform, getComputedStyle(el).textShadow])).toEqual(['uppercase', 'none']);
      expect((await heading.boundingBox()).y, 'under the night’s own menu').toBeGreaterThan((await scotch.boundingBox()).y);
      // the signature cards, every one the night doesn't pick, in the bar's order, under their heading and the filter
      await expect(regular.getByRole('heading', { level: 2, name: W.regularSig })).toBeVisible();
      await expect(cardNames(regular)).toHaveText(await signatureNames({ backend: privateBackend, but: ['Tarator'] }));
      await expect(regular.getByRole('group', { name: W.filter }).getByRole('button')).toHaveText(W.chips);
      // the classic cocktails the night doesn't pick
      await expect(regular.getByRole('region', { name: W.regularClassics }).locator('.mrow')).toHaveText([W.daiquiri]);
      // the shots and the sets, and the spirits' accordions but the one the night picks, the first open
      await expect(regular.locator('section#shots .mrow').first()).toBeVisible();
      const accordions = regular.locator('details');
      await expect(accordions).toHaveCount(9);
      await expect(accordions.filter({ hasText: W.scotch })).toHaveCount(0);
      await expect(accordions.first()).toHaveAttribute('open', '');

      // a picked cocktail is there once, in the night's part, at its Night price; so is the picked classic
      const taratorCards = main.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Tarator' }) });
      await expect(taratorCards).toHaveCount(1);
      await expect(taratorCards).toHaveAttribute('id', 'tarator');
      await expect(taratorCards).toContainText(lang === 'bg' ? '8 €' : '€8');
      await expect(main.locator('.mrow').filter({ hasText: /^Negroni/ })).toHaveCount(1);

      // nothing of the regular menu's title block: no «Меню», no happy hour line
      await expect(page.getByRole('heading', { name: W.menu, exact: true })).toHaveCount(0);
      await expect(main.getByText('Happy hour')).toBeHidden();
      // never two elements by one id
      expect(await idsTwice(page)).toEqual([]);

      // the category bar: the night's parts' chips, then one to the regular menu's heading
      await expect(catbar({ page, lang }).getByRole('link').filter({ visible: true })).toHaveText([W.potions, W.sig, W.classics, W.scotch, W.regular]);
      await catbar({ page, lang }).getByRole('link', { name: W.regular }).click();
      await expect(heading).toBeInViewport();

      await page.evaluate(() => scrollTo(0, 0));
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test('the base-spirit filter acts on the regular part alone: the night’s picked cocktails stay as they are', async ({ page, privateBackend }) => {
    const W = WORDS.bg;
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });
    await openMenu({ page, backend: privateBackend, lang: 'bg' });
    const main = page.getByRole('main');
    const regular = regularPart({ page, lang: 'bg' });
    const filter = regular.getByRole('group', { name: W.filter });
    const nightCard = main.locator('#cocktails').getByRole('article');
    const nightClassic = main.locator('#classics .mrow');

    await filter.getByRole('button', { name: /^Ром \d+$/ }).click();
    await expect(cardNames(regular)).toHaveText(['Blue’s’our', 'Kiss Me']);
    await expect(regular.getByRole('region', { name: W.regularClassics }).locator('.mrow').filter({ visible: true })).toHaveText([W.daiquiri]);
    await expect(nightCard).toBeVisible();
    await expect(nightClassic).toBeVisible();

    // gin: the regular part has no classic one left, so its classics go; the night's Negroni, on gin, stays
    await filter.getByRole('button', { name: /^Джин \d+$/ }).click();
    await expect(cardNames(regular)).toHaveText(['Eden Garden', 'French 69']);
    await expect(regular.getByRole('region', { name: W.regularClassics })).toBeHidden();
    await expect(nightClassic).toBeVisible();
    await expect(nightCard).toBeVisible();
    await expect(page.getByRole('group', { name: W.filter }), 'the one filter, the regular part’s').toHaveCount(1);
  });

  test('with the switch off, the page is as #49 draws the night, and so it is for a backend from before #59, whose night says nothing of it', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend);
    expect(night.showsRegularMenu, 'off unless ticked').toBe(false);
    await switchOn({ backend: privateBackend, night });
    await openMenu({ page, backend: privateBackend, lang: 'bg' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    await expect(page.getByRole('heading', { name: WORDS.bg.regular })).toHaveCount(0);
    await expect(page.locator('details')).toHaveCount(0);
    await expect(catbar({ page, lang: 'bg' }).getByRole('link').filter({ visible: true })).toHaveText(['Отвари', 'Авторски коктейли', 'Класически коктейли', 'Шотландско уиски']);
    const asNow = await readAloud(page);

    // the answer as a backend from before #59 gives it: no `regular` at all
    const before59 = await page.context().newPage();
    await H.answerChangedTo({
      page: before59, backend: privateBackend, path: '/public/special-night',
      change: answer => ({ ...answer, menu: { ...answer.menu, regular: undefined } })
    });
    await openMenu({ page: before59, backend: privateBackend, lang: 'bg' });
    await expect(before59.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    expect(await readAloud(before59)).toBe(asNow);
  });

  test('a regular part that can’t be drawn (a signature cocktail in it without its photo): the regular menu, exactly as with no night on, and nothing of the night', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await openMenu({ page, backend: privateBackend, lang: 'bg' });
    const before = await readAloud(page);

    await switchOn({ backend: privateBackend, night });
    await H.answerChangedTo({
      page, backend: privateBackend, path: '/public/special-night',
      change: answer => {
        answer.menu.regular.cocktails[3].photo = null;   // the night's own parts are made by then
        return answer;
      }
    });
    await page.reload();
    await H.waitUntilFilled(page);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Меню');
    expect(await readAloud(page)).toEqual(before);
    expect(await idsTwice(page)).toEqual([]);
  });

  test('without the base spirits (their read fails), the regular part has no filter, and every cocktail of it shows', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });
    await page.route(`${privateBackend.url}/public/base-spirits`, route => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '' }));
    await openMenu({ page, backend: privateBackend, lang: 'en' });

    const regular = regularPart({ page, lang: 'en' });
    await expect(regular.getByRole('heading', { level: 2, name: '12 cocktails, €6 to €12.', exact: true })).toBeVisible();
    await expect(cardNames(regular)).toHaveCount(12);
    await expect(page.getByRole('group', { name: WORDS.en.filter })).toHaveCount(0);
  });

  test('a link to a cocktail or a category the night didn’t pick lands on it in the regular part: #blue, as the home page’s index gives it, and #vodka, opened', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });

    await openMenu({ page, backend: privateBackend, lang: 'bg', hash: '#blue' });
    await expect(regularPart({ page, lang: 'bg' }).getByRole('article').and(page.locator('#blue'))).toBeInViewport();

    const guest = await page.context().newPage();
    await openMenu({ page: guest, backend: privateBackend, lang: 'en', hash: '#vodka' });
    const vodka = regularPart({ page: guest, lang: 'en' }).locator('details#vodka');
    await expect(vodka).toBeInViewport();
    await expect(vodka).toHaveAttribute('open', '');
  });

  test('a link to the shots or the spirits, as the menu’s structured data names them, lands in the regular part when the night has no part by that name: #shots, #spirits', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });

    for (const hash of ['#shots', '#spirits']) {
      const guest = await page.context().newPage();
      await openMenu({ page: guest, backend: privateBackend, lang: 'en', hash });
      const part = regularPart({ page: guest, lang: 'en' }).locator(`section${hash}`);
      await expect(part.locator('.mrow').first()).toBeVisible();
      await expect(part, `${hash}: in the regular part`).toBeInViewport();
      expect(await idsTwice(guest)).toEqual([]);
      await guest.close();
    }
  });

  test('a night that picks the Shots category keeps #shots: a link to it lands on the night’s part, the regular part’s shots are #regular-shots, and no id is there twice', async ({ page, privateBackend }) => {
    // the sets are a Section of their own (#60), so the Shots Section gets a second category: the one the regular part
    // still has once the night picks the shots
    await privateBackend.callAsAdmin({
      method: 'POST', path: '/admin/categories',
      body: {
        slug: 'hot-shots', section: 'shots', name: { bg: 'Горещи шотове', en: 'Hot shots' }, servingSize: null, position: 2,
        items: [{ id: null, name: { bg: 'Inferno', en: 'Inferno' }, note: null, price: 300, hidden: false }]
      }
    });
    const ids = await idsOf(privateBackend);
    const night = await privateBackend.addSpecialNight({ ...HALLOWEEN, showsRegularMenu: true, menu: { ownGroups: [], picks: [{ kind: 'category', id: ids['Шотове'], nightPrice: null }] } });
    await switchOn({ backend: privateBackend, night });

    await openMenu({ page, backend: privateBackend, lang: 'en', hash: '#shots' });
    const shots = page.locator('section#shots');
    await expect(shots).toHaveAccessibleName('Shots');
    await expect(regularPart({ page, lang: 'en' }).locator('#shots'), 'the night’s part').toHaveCount(0);
    await expect(shots).toBeInViewport();
    // the regular part's Shots Section: the other category alone, the night having picked the shots
    const regularShots = regularPart({ page, lang: 'en' }).locator('section#regular-shots');
    await expect(regularShots).toHaveAccessibleName('Shots');
    await expect(regularShots.locator('.mrow')).toHaveCount(1);
    await expect(regularShots.locator('.mrow')).toContainText('Inferno');
    expect(await idsTwice(page)).toEqual([]);
  });

  test('a change on the regular menu shows on the night at the next load: nothing is copied', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });
    await openMenu({ page, backend: privateBackend, lang: 'bg' });
    const regular = regularPart({ page, lang: 'bg' });
    const blue = regular.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Blue’s’our' }) });
    await expect(blue).toContainText('6 €');

    const cocktails = await privateBackend.callAsAdmin({ path: '/admin/cocktails' });
    const { id, photo: _photo, ...details } = cocktails.find(c => c.slug === 'blue');
    await privateBackend.callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${id}`, body: { ...details, price: 750 } });
    await page.reload();
    await H.waitUntilFilled(page);

    await expect(blue).toContainText('7,50 €');
  });
});

test.describe('the admin panel and the preview', () => {
  test('a night with no line and nothing picked can’t be switched on until «Покажи и редовното меню» is ticked and saved; then it can, and the menu page shows its Banner, title and the regular menu; Duplicate keeps it ticked', async ({ page, privateBackend }) => {
    await privateBackend.addSpecialNight({ title: { bg: 'Гост DJ', en: 'Guest DJ' } });
    await openNights({ page, backend: privateBackend });

    // nothing to show: switching it on is refused, in words that name the switch
    await row({ page, title: 'Гост DJ' }).getByRole('button', { name: 'Включи' }).click();
    await expect(said({ page, text: '„Гост DJ“ не е включена: менюто на включена вечер не може да е празно. Добави ред, избери нещо от менюто на бара или покажи и редовното меню.' })).toBeVisible();
    expect(await titlesOn(privateBackend)).toEqual([]);

    // the switch, ticked in its form and saved
    await row({ page, title: 'Гост DJ' }).getByRole('button', { name: 'Промени' }).click();
    const form = section(page).getByRole('form', { name: /специална вечер/ });
    const box = form.getByRole('checkbox', { name: 'Покажи и редовното меню' });
    await expect(box).not.toBeChecked();
    await box.check();
    await form.getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    expect((await privateBackend.callAsAdmin({ path: '/admin/special-nights' }))[0].showsRegularMenu).toBe(true);

    await row({ page, title: 'Гост DJ' }).getByRole('button', { name: 'Включи' }).click();
    await expect(said({ page, text: '„Гост DJ“ е включена.' })).toBeVisible();
    expect(await titlesOn(privateBackend)).toEqual(['Guest DJ']);

    const guest = await page.context().newPage();
    await openMenu({ page: guest, backend: privateBackend, lang: 'en' });
    await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Guest DJ');
    await expect(guest.getByRole('main').getByRole('img', { name: BANNER_ALT.en })).toBeVisible();
    const regular = regularPart({ page: guest, lang: 'en' });
    await expect(cardNames(regular)).toHaveText(await signatureNames({ backend: privateBackend }));
    await expect(regular.locator('details')).toHaveCount(10);
    await expect(catbar({ page: guest, lang: 'en' }).getByRole('link').filter({ visible: true })).toHaveText(['Regular menu']);
    expect(await idsTwice(guest)).toEqual([]);
    await guest.close();

    // its copy has the switch ticked too
    await row({ page, title: 'Гост DJ' }).getByRole('button', { name: 'Дублирай' }).click();
    await expect(said({ page, text: 'Копието е добавено: „Гост DJ (копие)“.' })).toBeVisible();
    await row({ page, title: 'Гост DJ (копие)' }).getByRole('button', { name: 'Промени' }).click();
    await expect(box).toBeChecked();
    // and a new night's form starts with it unticked
    await form.getByRole('button', { name: 'Откажи промяната' }).click();
    await expect(box).not.toBeChecked();
  });

  test('the preview of a night that is off shows the regular menu under it, as guests would see it', async ({ page, privateBackend }) => {
    const night = await addHalloween(privateBackend, { showsRegularMenu: true });
    const token = await privateBackend.logIn();
    await openMenu({ page, backend: privateBackend, lang: 'bg', query: { preview: night.id }, token });

    await expect(page.getByRole('main').getByRole('status')).toHaveText('Преглед — гостите не виждат това');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    const regular = regularPart({ page, lang: 'bg' });
    await expect(regular.getByRole('heading', { level: 2, name: WORDS.bg.regular, exact: true })).toBeVisible();
    await expect(cardNames(regular)).toHaveText(await signatureNames({ backend: privateBackend, but: ['Tarator'] }));
    expect(await idsTwice(page)).toEqual([]);
    expect(await titlesOn(privateBackend)).toEqual([]);
  });
});
