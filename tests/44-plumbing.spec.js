// #44 The shared plumbing the venue, categories and cocktails work (#39–#41) builds on. On the public pages: one
// request per endpoint however many parts of the page need it, and a language switch and a category bar that take in
// content arriving after start-up. In the tests: waiting for the content, and changing it as the admin does. In the
// admin panel: one section at a time, chosen in the nav, each loaded and cleared on its own.
//
// The venue, categories and cocktails reads don't exist yet, so the parts these tests add to a page load the events,
// as a later part would load its own endpoint, through the page's own OC.fill.
const { test, expect, sharedBackendUrl } = require('./backend');
const { ADMIN_PASSWORD } = require('../backend/tests/support/valid-env.ts');
const H = require('./helpers');

const CORS = { 'Access-Control-Allow-Origin': '*' };
const EVENT = { date: '2026-11-28', title: { bg: 'Диско събота · DJ Иво', en: 'Disco Saturday · DJ Ivo' }, entryFee: 1500 };

/**
 * Add a part to the page that needs the events too, with its own box (a <section id>), filled through OC.fill. It shows
 * the English titles it got ('none' for none), then changes what it got all the way down, rewriting each title and
 * emptying the list, as a render that reworks, sorts or trims what it got might: no other part may notice.
 */
const addPartNeedingEvents = ({ page, id }) => page.evaluate(id => {
  const box = Object.assign(document.createElement('section'), { id });
  document.querySelector('main').append(box);
  OC.fill(box, '/public/events', events => {
    box.textContent = events.map(e => e.title.en).join(', ') || 'none';
    events.forEach(e => { e.title.en = 'rewritten'; });
    events.length = 0;
  });
}, id);

test.describe('one request per endpoint, however many parts of the page need it', () => {
  test('a part that asks while the request is out, and one that asks once it has landed, share it', async ({ page }) => {
    let requests = 0, answer;
    const held = new Promise(resolve => { answer = resolve; });
    await page.route(`${sharedBackendUrl()}/public/events`, async route => {
      requests++;
      await held;
      await route.fulfill({ headers: CORS, json: [EVENT] });
    });
    await H.openPage(page, '/en/index.html');
    await addPartNeedingEvents({ page, id: 'second' });   // the gig list's request is still out
    answer();
    const music = page.getByRole('region', { name: 'Saturdays often have a DJ.' });
    await H.waitUntilFilled(music);
    await expect(music.getByRole('listitem')).toHaveText(['28.11 Disco Saturday · DJ Ivo entry €15'], { useInnerText: true });
    await H.waitUntilFilled(page.locator('#second'));
    await expect(page.locator('#second')).toHaveText('Disco Saturday · DJ Ivo');

    await addPartNeedingEvents({ page, id: 'third' });   // after it has landed
    await H.waitUntilFilled(page.locator('#third'));
    await expect(page.locator('#third')).toHaveText('Disco Saturday · DJ Ivo');
    expect(requests, 'requests for /public/events').toBe(1);
  });

  test('a request that fails leaves every part that needs it unavailable, and is not sent again', async ({ page }) => {
    let requests = 0;
    await page.route(`${sharedBackendUrl()}/public/events`, route => {
      requests++;
      return route.fulfill({ status: 500, headers: CORS, json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' } });
    });
    await H.openPage(page, '/index.html');
    await H.waitUntilFilled(page.getByRole('region', { name: 'В събота често има DJ.' }), { state: 'unavailable' });
    await addPartNeedingEvents({ page, id: 'second' });
    await H.waitUntilFilled(page.locator('#second'), { state: 'unavailable' });
    // every part of the page has settled: the parts with content of their own (the venue settings' parts, #39, among
    // them) are in, only the events failed
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    expect(requests, 'requests for /public/events').toBe(1);
  });
});

test.describe('a test waits for the content before reading it', () => {
  test('waiting for the whole page holds until its parts have landed, even when asked before the page has started them', async ({ page }) => {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/js/main.js', async route => { await held; await route.continue(); });
    await H.pointAtBackend(page, sharedBackendUrl());
    await page.goto('/index.html', { waitUntil: 'commit' });   // the page's script hasn't run: no part has started
    let started = false;
    const waited = H.waitUntilFilled(page).then(() => started);
    await page.waitForTimeout(1000);   // time enough for a wait that doesn't hold to end
    started = true;
    release();
    expect(await waited, 'the wait ended before the page had started its parts').toBe(true);
    await expect(page.getByRole('region', { name: 'В събота често има DJ.' })).toHaveAttribute('data-oc-state', 'ready');
  });
});

test.describe('a test changes content the way the admin panel does', () => {
  test('an admin call the backend refuses throws, carrying the status and the body, for a test about the refusal', async ({ privateBackend }) => {
    await expect(privateBackend.callAsAdmin({ method: 'POST', path: '/admin/events', body: {} }))
      .rejects.toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } });
  });
});

/**
 * A category that arrives after start-up, through OC.fill, as one from the backend will: `accordion` (its HTML) goes at
 * the head of the menu's spirits, and `chip` (its HTML, if given) into the category bar, before Vodka's.
 */
const addLateCategory = ({ page, accordion, chip = '' }) => page.evaluate(({ accordion, chip }) => {
  const spirits = document.getElementById('spirits');
  OC.fill(spirits, '/public/events', () => {
    spirits.querySelector('.mcats').insertAdjacentHTML('afterbegin', accordion);
    if (chip) document.querySelector('.catnav a[href="#vodka"]').insertAdjacentHTML('beforebegin', chip);
  });
}, { accordion, chip });

/** A cocktail card that arrives after start-up, through OC.fill, as one from the backend will: `card` (its HTML) goes
 *  at the head of the menu's cocktail grid. */
const addLateCard = ({ page, card }) => page.evaluate(card => {
  const cocktails = document.getElementById('cocktails');
  OC.fill(cocktails, '/public/events', () => {
    cocktails.querySelector('[data-oc-grid]').insertAdjacentHTML('afterbegin', card);
  });
}, card);

/**
 * Keep the page still while content lands. When content lands above what the visitor reads, the browser's scroll
 * anchoring scrolls the page to keep that in place, and any scroll sets the language switch and the category bar to
 * work on its own. With it off, only 'oc:filled' can tell them that content has landed.
 */
const holdStill = page => page.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; });

const toEnglish = page => page.getByRole('group', { name: H.CHROME.bg.langGroup }).getByRole('link', { name: 'EN' });
const categoryChip = ({ page, name }) => page.getByRole('navigation', { name: 'Категории' }).getByRole('link', { name, exact: true });

test.describe('the language switch takes in content that arrives after start-up', () => {
  test('reading an open accordion that came from the backend, the switch opens the other menu at it', async ({ page }) => {
    await H.openPage(page, '/mainmenu/index.html');
    await H.waitUntilFilled(page);   // the menu's own categories first (#40)
    await addLateCategory({ page, accordion: '<details class="mcat" id="late" open><summary>Късно</summary><div style="height:1200px"></div></details>' });
    await H.waitUntilFilled(page.locator('#spirits'));
    await page.locator('#late').evaluate(el => el.scrollIntoView());
    await page.evaluate(() => scrollBy(0, 40));
    await expect(toEnglish(page)).toHaveAttribute('href', '../en/mainmenu/index.html#late');
  });

  test('a card that lands where the visitor is reading, with nothing else moving the page, is taken in at once', async ({ page }) => {
    await H.openPage(page, '/mainmenu/index.html');
    await H.waitUntilFilled(page);   // the menu's own categories first (#40)
    await holdStill(page);
    await page.locator('[data-oc-grid]').evaluate(grid => grid.scrollIntoView());
    await expect(toEnglish(page), 'the switch carries the part the scroll brought up').toHaveAttribute('href', /#[\w-]+$/);
    // a whole row of the grid, tall enough to push every card after it below the line the switch reads at
    await addLateCard({ page, card: '<article class="cc" id="late" style="grid-column:1/-1;height:1200px"></article>' });
    await expect(toEnglish(page)).toHaveAttribute('href', '../en/mainmenu/index.html#late');
  });
});

test.describe('the category bar takes in categories that arrive after start-up', () => {
  test('a link straight to one opens it once it has arrived, and the bar marks its chip; closed again, a later landing leaves it closed', async ({ page }) => {
    await page.setViewportSize(H.VIEWPORTS.phone);
    await H.openPage(page, '/mainmenu/index.html#late');
    await H.waitUntilFilled(page);   // the menu's own categories first (#40)
    await expect(page.locator('#late')).toHaveCount(0);
    await addLateCategory({
      page,
      accordion: '<details class="mcat" id="late"><summary><span class="t">Късно</span></summary><div class="mlist"><div class="mrow"><span class="nm">Късен ред</span></div></div></details>',
      chip: '<a class="chip" href="#late">Късно</a>'
    });
    const late = page.locator('#late');
    await expect(late).toHaveJSProperty('open', true);
    await expect(late.getByText('Късен ред')).toBeInViewport();
    await expect(categoryChip({ page, name: 'Късно' })).toHaveAttribute('aria-current', 'true');

    await late.getByText('Късно', { exact: true }).click();   // the visitor closes it
    await expect(late).toHaveJSProperty('open', false);
    await addPartNeedingEvents({ page, id: 'later' });
    await H.waitUntilFilled(page.locator('#later'));
    await expect(late, 'closed by the visitor, it stays closed when more content lands').toHaveJSProperty('open', false);
  });

  test('a category that lands at the line the bar reads at, with nothing else moving the page, gets its chip marked', async ({ page }) => {
    await H.openPage(page, '/mainmenu/index.html');
    await H.waitUntilFilled(page);   // the menu's own categories first (#40)
    await holdStill(page);
    await page.locator('#vodka').evaluate(el => el.scrollIntoView());   // just under the bar
    await expect(categoryChip({ page, name: 'Водка' })).toHaveAttribute('aria-current', 'true');
    // closed, so it opens nothing: it lands where Vodka was, and pushes Vodka below the line
    await addLateCategory({
      page,
      accordion: '<details class="mcat" id="late"><summary><span class="t">Късно</span></summary><div class="mlist"><div class="mrow"><span class="nm">Късен ред</span></div></div></details>',
      chip: '<a class="chip" href="#late">Късно</a>'
    });
    await expect(categoryChip({ page, name: 'Късно' })).toHaveAttribute('aria-current', 'true');
    await expect(categoryChip({ page, name: 'Водка' })).not.toHaveAttribute('aria-current');
  });
});

// The admin panel: the nav and its sections. The panel speaks Bulgarian only.
const ADMIN = '/admin/';
const SECTIONS = ['Събития', 'Заведение', 'Happy hour', 'Категории', 'Коктейли', 'Специални вечери'];
const nav = page => page.getByRole('navigation', { name: 'Раздели' });
/** The sections on screen: while signed in, only ever one. */
const shownSections = page => page.getByRole('main').getByRole('region');

/** `name`'s section alone is on screen, under its own heading, and its link alone is marked as the current one. */
async function expectOnlySection({ page, name }) {
  await expect(shownSections(page)).toHaveCount(1);
  await expect(shownSections(page)).toHaveAccessibleName(name);
  await expect(shownSections(page).getByRole('heading', { level: 1 })).toHaveText(name);
  for (const other of SECTIONS) {
    const link = nav(page).getByRole('link', { name: other, exact: true });
    if (other === name) await expect(link).toHaveAttribute('aria-current', 'page');
    else await expect(link).not.toHaveAttribute('aria-current');
  }
}

/**
 * Serve the panel with code of the test's own in the later sections' slots of admin.js, where those sections' code
 * sits: `code` maps a slot (venue, categories, cocktails) to the JavaScript that takes the place of what its block holds
 * (a section's own code would register the section a second time). The file may come with LF or CRLF line endings, as
 * git checked it out; the added line ends the way the file's lines do.
 */
async function withSlotCode({ page, code }) {
  await page.route('**/admin/admin.js', async route => {
    const res = await route.fetch();
    let body = await res.text();
    for (const [slot, js] of Object.entries(code)) {
      const block = new RegExp(`(// \\[#\\d+ ${slot}\\][^\\r\\n]*\\r?\\n\\s*\\{(\\r?\\n))[\\s\\S]*?(\\s*\\}\\r?\\n\\s*// \\[/#\\d+ ${slot}\\])`);
      if (!block.test(body)) throw new Error(`admin.js has no [${slot}] slot`);
      body = body.replace(block, (all, start, eol, end) => `${start}${js}${eol}${end}`);
    }
    await route.fulfill({ response: res, body });
  });
}

test.describe('the admin panel shows one section at a time', () => {
  // the shared backend: these only sign in and read
  test('the nav has a link per section; the one chosen alone shows, marked as current; back and reload keep to it', async ({ page }) => {
    await H.openPage(page, ADMIN);
    await H.signIn({ page, password: ADMIN_PASSWORD });
    await expect(nav(page).getByRole('link')).toHaveText(SECTIONS);
    await expectOnlySection({ page, name: 'Събития' });   // the first, on signing in
    for (const name of ['Заведение', 'Категории', 'Коктейли', 'Събития']) {
      await nav(page).getByRole('link', { name, exact: true }).click();
      await expectOnlySection({ page, name });
    }
    await page.goBack();
    await expectOnlySection({ page, name: 'Коктейли' });
    await page.reload();
    await expectOnlySection({ page, name: 'Коктейли' });
  });

  test('signing out leaves no section, and nothing a section showed; signing in again loads them', async ({ page }) => {
    await H.openPage(page, ADMIN);
    await H.signIn({ page, password: ADMIN_PASSWORD });
    const past = page.getByRole('list', { name: /^Минали/ });
    await expect(past.getByRole('listitem')).toHaveCount(2);
    await page.getByRole('button', { name: 'Изход' }).click();
    await expect(shownSections(page)).toHaveAccessibleName('Вход');
    await expect(nav(page)).toBeHidden();
    await expect(page.getByText('Halloween', { exact: false }), 'a past event, anywhere in the page').toHaveCount(0);
    await H.signIn({ page, password: ADMIN_PASSWORD });
    await expectOnlySection({ page, name: 'Събития' });
    await expect(past.getByRole('listitem')).toHaveCount(2);
  });

  test('a section whose code fails as it loads or clears stops none of the others, and signing out still signs out', async ({ page }) => {
    const thrown = [], logged = [];
    page.on('pageerror', e => thrown.push(e.message));
    page.on('console', m => { if (m.type() === 'error') logged.push(m.text()); });
    // Venue throws, Categories' promises reject; Cocktails, registered after both, shows a line while loaded
    await withSlotCode({
      page,
      code: {
        venue: `registerSection({ id: 'venue', load() { throw new Error('Venue failed to load'); }, clear() { throw new Error('Venue failed to clear'); } });`,
        categories: `registerSection({ id: 'categories', load: async () => { throw new Error('Categories failed to load'); }, clear: async () => { throw new Error('Categories failed to clear'); } });`,
        // clear() takes away only the line load() put there, if it is there: never the section's own parts
        cocktails: `registerSection({ id: 'cocktails', load() { $('#cocktails').append(Object.assign(el('p', 'ad-voice', 'Коктейлите са заредени.'), { id: 'cocktails-loaded' })); }, clear() { const line = $('#cocktails-loaded'); if (line) line.remove(); } });`
      }
    });
    await H.openPage(page, ADMIN);
    await H.signIn({ page, password: ADMIN_PASSWORD });
    await expect(page.getByRole('list', { name: /^Минали/ }).getByRole('listitem')).toHaveCount(2);
    await nav(page).getByRole('link', { name: 'Коктейли' }).click();
    await expect(shownSections(page).getByText('Коктейлите са заредени.')).toBeVisible();

    await page.getByRole('button', { name: 'Изход' }).click();
    await expect(shownSections(page)).toHaveAccessibleName('Вход');
    await expect(nav(page)).toBeHidden();
    await expect(page.getByText('Коктейлите са заредени.'), 'cleared, though two sections before it failed to').toHaveCount(0);
    expect(thrown, 'failures that reached the page').toEqual([]);
    for (const failure of ['Venue failed to load', 'Categories failed to load', 'Venue failed to clear', 'Categories failed to clear']) {
      expect(logged.join('\n'), 'each failure is told in the console').toContain(failure);
    }
  });

  test('a section registered twice stops the panel as it starts, saying which', async ({ page }) => {
    const thrown = [];
    page.on('pageerror', e => thrown.push(e.message));
    await withSlotCode({ page, code: { venue: `registerSection({ id: 'events' });` } });
    await H.openPage(page, ADMIN);
    await expect.poll(() => thrown).toEqual(['registerSection: the section "events" is registered already']);
  });

  test('back from another section, Events adds, changes and deletes as before', async ({ page, privateBackend }) => {
    const upcoming = () => privateBackend.callAsAdmin({ path: '/admin/events' }).then(all => all.filter(e => e.upcoming).map(e => [e.date, e.title.en, e.entryFee]));
    await H.openPage(page, ADMIN, { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });
    await nav(page).getByRole('link', { name: 'Категории' }).click();
    await nav(page).getByRole('link', { name: 'Събития' }).click();

    const form = page.getByRole('form', { name: 'Ново събитие' });
    await form.getByLabel('Дата').fill(EVENT.date);
    await form.getByLabel('Заглавие на български').fill(EVENT.title.bg);
    await form.getByLabel('Заглавие на английски').fill(EVENT.title.en);
    await form.getByLabel(/^Вход/).fill('15');
    await form.getByRole('button', { name: 'Добави събитие' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Събитието е добавено.' })).toBeVisible();
    expect(await upcoming()).toEqual([['2026-11-28', 'Disco Saturday · DJ Ivo', 1500]]);

    const list = page.getByRole('list', { name: 'Предстоящи' });
    await list.getByRole('button', { name: 'Промени' }).click();
    await page.getByRole('form', { name: 'Промяна на събитие' }).getByLabel(/^Вход/).fill('12,50');
    await page.getByRole('button', { name: 'Запази промените' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Промените са запазени.' })).toBeVisible();
    expect(await upcoming()).toEqual([['2026-11-28', 'Disco Saturday · DJ Ivo', 1250]]);

    await list.getByRole('button', { name: 'Изтрий' }).click();
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await expect(ask).toContainText('Да изтрия ли „Диско събота · DJ Иво“ (28.11.2026)?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Събитието е изтрито.' })).toBeVisible();
    expect(await upcoming()).toEqual([]);
  });
});
