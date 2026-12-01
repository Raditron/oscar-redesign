// #50 Special nights, slice 4 of 4 (#46): an Admin previews any Special night, on or off. «Преглед» on a night's row
// in the panel opens the menu page in a new tab at ?preview=<id>, and the page shows that night exactly as guests would
// see it while it is on (#49's drawing), under a bar that says it is a preview («Преглед — гостите не виждат това»,
// "Preview — guests don't see this"), and asks search engines not to index it. The page reads the night with the
// panel's Session, which the new tab gets a copy of; with no Session, or one the backend refuses, or an id no night has,
// it ignores `preview` and shows what guests see. Previewing never changes which night is on.
//
// Every test adds nights, and some switch one on, so each runs against a backend of its own (the privateBackend
// fixture, tests/backend.js).
const { test, expect, BANNER_ALT, plainNight, switchOn, titlesOn } = require('./backend');
const H = require('./helpers');

/* the admin panel's Special nights section, and a night's row in its list */
const { nightsSection: section, nightRow: row } = H;

const ADMIN = '/admin/';

const BAR = { bg: 'Преглед — гостите не виждат това', en: 'Preview — guests don’t see this' };
const MENU = { bg: 'Меню', en: 'Menu' };

/** A night with one line of its own (Отвара / Brew, 7 €), titled `bg` and `en`, with a short text. */
const night = ({ bg, en }) => ({ ...plainNight({ bg, en }), shortText: { bg: 'DJ от 22:00', en: 'DJ from 22:00' } });
const HALLOWEEN = night({ bg: 'Хелоуин', en: 'Halloween' });
const NEW_YEAR = night({ bg: 'Нова година', en: 'New Year' });

/* ---- the menu page ---- */
/** The preview bar, in the page's main part. */
const bar = page => page.getByRole('main').getByRole('status');
const robots = page => page.locator('meta[name="robots"]');

/** Give the tab a Session, `token`, where the admin panel keeps it, before any page of it loads. */
const giveSession = ({ page, token }) => page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [H.ADMIN_TOKEN_KEY, token]);

/** Open the menu page in `lang` at `query` on `backend`'s data, every part landed; `token` in the tab's sessionStorage. */
async function openMenu({ page, backend, lang, query, token }) {
  if (token !== undefined) await giveSession({ page, token });
  await H.openPage(page, H.page(lang, 'menu').path, { backend: backend.url, query });
  await H.waitUntilFilled(page);
}

/** What a guest sees, in a browser of their own (another context: no Session, nothing shared with the Admin's tabs). */
async function guestMenu({ browser, backend, lang = 'bg' }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openMenu({ page, backend, lang });
  return { page, close: () => context.close() };
}

test.describe('an Admin previews a night', () => {
  test('«Преглед» on a night that is off opens the menu page in a new tab: its Banner, title and menu under the preview bar, marked noindex; a guest still sees the regular menu, the night stays off; the axe scan passes', async ({ page, browser, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(HALLOWEEN);
    // the new tab is the page's own: pointed at this backend as well (window.OC_API, on every page of the context)
    await H.pointAtBackend(page.context(), privateBackend.url);
    await H.openPage(page, ADMIN, { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
    await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);

    const [preview] = await Promise.all([
      page.waitForEvent('popup'),
      row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Преглед „Хелоуин“' }).click()
    ]);
    await preview.waitForLoadState();
    expect(new URL(preview.url()).pathname).toBe('/mainmenu/index.html');
    expect(new URL(preview.url()).searchParams.get('preview')).toBe(halloween.id);
    await H.waitUntilFilled(preview);
    // the tab keeps its copy of the Session but holds no handle on the panel's tab
    expect(await preview.evaluate(() => window.opener === null), 'cut loose from the panel').toBe(true);

    const main = preview.getByRole('main');
    await expect(bar(preview)).toHaveText(BAR.bg);
    await expect(bar(preview)).toBeVisible();
    await expect(main.getByRole('img', { name: BANNER_ALT.bg })).toBeVisible();
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
    await expect(main.getByText('DJ от 22:00', { exact: true })).toBeVisible();
    await expect(main.getByRole('region', { name: 'Отвари' }).locator('.mrow')).toHaveText([/^Отвара\s*7 €$/]);
    await expect(preview.getByRole('heading', { name: MENU.bg, exact: true })).toHaveCount(0);
    // the bar is the first thing under the header, above the Banner
    const barBox = await bar(preview).boundingBox();
    expect(barBox.y, 'above the Banner').toBeLessThan((await main.getByRole('img', { name: BANNER_ALT.bg }).boundingBox()).y);
    await expect(robots(preview)).toHaveAttribute('content', 'noindex');
    await H.expectNoSeriousA11yViolations(preview);

    // a guest, meanwhile, sees the regular menu; the night is still off
    const guest = await guestMenu({ browser, backend: privateBackend });
    await expect(guest.page.getByRole('heading', { level: 1 })).toHaveText(MENU.bg);
    await expect(bar(guest.page)).toHaveCount(0);
    await expect(robots(guest.page)).toHaveCount(0);
    await guest.close();
    expect(await titlesOn(privateBackend)).toEqual([]);

    // a night that is on has its «Преглед» too
    await switchOn({ backend: privateBackend, night: halloween });
    await page.reload();
    await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Изключи' })).toBeVisible();
    await expect(row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Преглед „Хелоуин“' })).toBeVisible();
  });

  test('the English page: a night that is off, previewed while another is on, is the one shown, under the bar in English; guests still see the one on; the language switch keeps the preview; the axe scan passes', async ({ page, browser, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(HALLOWEEN);
    const newYear = await privateBackend.addSpecialNight(NEW_YEAR);
    await switchOn({ backend: privateBackend, night: newYear });

    await openMenu({ page, backend: privateBackend, lang: 'en', query: { preview: halloween.id }, token: await privateBackend.logIn() });

    await expect(bar(page)).toHaveText(BAR.en);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halloween');
    await expect(page.getByRole('main').getByRole('region', { name: 'Potions' }).locator('.mrow')).toHaveText([/^Brew\s*€7$/]);
    await expect(robots(page)).toHaveAttribute('content', 'noindex');
    await H.expectNoSeriousA11yViolations(page);

    const guest = await guestMenu({ browser, backend: privateBackend, lang: 'en' });
    await expect(guest.page.getByRole('heading', { level: 1 })).toHaveText('New Year');
    await guest.close();
    expect(await titlesOn(privateBackend)).toEqual(['New Year']);

    // the language switch: the other page, previewing the same night (a chip, a link within the page, keeps it too)
    const bg = page.getByRole('banner').getByRole('link', { name: 'BG', exact: true });
    await expect(bg).toHaveAttribute('href', new RegExp(`\\?preview=${halloween.id}$`));
    await page.getByRole('navigation', { name: 'Categories' }).getByRole('link', { name: 'Potions' }).click();
    expect(new URL(page.url()).searchParams.get('preview')).toBe(halloween.id);
    await page.mouse.wheel(0, 1);
    await expect(bg).toHaveAttribute('href', new RegExp(`\\?preview=${halloween.id}#`));
    await bg.click();
    await page.waitForURL(/\/mainmenu\/index\.html\?preview=/);
    await H.waitUntilFilled(page);
    await expect(bar(page)).toHaveText(BAR.bg);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Хелоуин');
  });
});

test.describe('without a Session the page ignores preview and shows what guests see', () => {
  test('?preview=<id> with no Session: the regular menu, no bar, not marked noindex, and nothing asked of the admin side', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(HALLOWEEN);
    const network = H.watchNetwork(page);

    await openMenu({ page, backend: privateBackend, lang: 'bg', query: { preview: halloween.id } });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(MENU.bg);
    await expect(bar(page)).toHaveCount(0);
    await expect(robots(page)).toHaveCount(0);
    expect(network.requests.filter(url => url.includes('/preview')), 'no preview read').toEqual([]);
    // the language switch is as ever
    await expect(page.getByRole('banner').getByRole('link', { name: 'EN', exact: true })).toHaveAttribute('href', '../en/mainmenu/index.html');
  });

  test('?preview=<id> with no Session while a night is on: that night, as guests see it, with no bar', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(HALLOWEEN);
    const newYear = await privateBackend.addSpecialNight(NEW_YEAR);
    await switchOn({ backend: privateBackend, night: newYear });

    await openMenu({ page, backend: privateBackend, lang: 'en', query: { preview: halloween.id } });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New Year');
    await expect(bar(page)).toHaveCount(0);
    await expect(robots(page)).toHaveCount(0);
  });

  for (const [how, id, token] of [
    ['a Session the backend refuses (an expired one)', null, 'not-a-token'],
    ['an id no night has', 'no-such-night', null]
  ]) {
    test(`${how}: what guests see, never an error`, async ({ page, privateBackend }) => {
      const halloween = await privateBackend.addSpecialNight(HALLOWEEN);

      await openMenu({ page, backend: privateBackend, lang: 'bg', query: { preview: id || halloween.id }, token: token || await privateBackend.logIn() });

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(MENU.bg);
      await expect(page.locator('#cocktails').getByRole('article').first(), 'the regular menu’s cards').toBeVisible();
      await expect(bar(page)).toHaveCount(0);
      await expect(robots(page)).toHaveCount(0);
    });
  }
});

test.describe('a preview that can’t be had falls back to what guests see, in good time', () => {
  test('the night previewed comes but can’t be drawn: the night guests see (the one on), with no bar, never the regular menu', async ({ page, privateBackend }) => {
    const halloween = await privateBackend.addSpecialNight(HALLOWEEN);
    const newYear = await privateBackend.addSpecialNight(NEW_YEAR);
    await switchOn({ backend: privateBackend, night: newYear });
    // the preview read answers, but with a night that can't be drawn: its own groups missing
    await page.route(`${privateBackend.url}/admin/special-nights/${halloween.id}/preview`, async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.menu.ownGroups = null;
      return route.fulfill({ response, json });
    });

    await openMenu({ page, backend: privateBackend, lang: 'en', query: { preview: halloween.id }, token: await privateBackend.logIn() });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New Year');
    await expect(page.getByRole('main').getByRole('region', { name: 'Potions' }).locator('.mrow')).toHaveText([/^Brew\s*€7$/]);
    await expect(bar(page)).toHaveCount(0);
    await expect(robots(page)).toHaveCount(0);
  });

  test('a backend that takes both reads and never answers: the page settles on the regular menu after 10 seconds, as without a preview, not after the two one after the other', async ({ page, hangingBackendUrl }) => {
    // the page's clock, stopped, so the test moves it on itself instead of waiting
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await giveSession({ page, token: 'a-session' });
    await H.openPage(page, H.page('bg', 'menu').path, { backend: hangingBackendUrl, query: { preview: 'a-night' } });
    const menu = page.locator('.v2-v1menu');

    await page.clock.runFor(9_900);
    await expect(menu, 'still waiting for the night').not.toHaveAttribute('data-oc-menu', /./);
    await page.clock.runFor(100);
    await expect(menu).toHaveAttribute('data-oc-menu', 'regular');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(MENU.bg);
    await expect(bar(page)).toHaveCount(0);
  });
});
