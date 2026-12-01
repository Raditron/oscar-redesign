// #47 Special nights, slice 1 of 4 (#46): the admin panel's «Специални вечери» section, where the bar's staff make
// the themed nights they run (Halloween, New Year's Eve, a guest bartender), each with a title, an optional short text
// and a Banner, and change, duplicate and delete them. The panel speaks Bulgarian only. Nothing here reaches the guest
// site: switching a night on does (#49, tests/49-special-night-on.spec.js).
//
// Every test changes content, so each runs against a backend of its own (the privateBackend fixture, tests/backend.js).
const path = require('node:path');
const { test, expect, BANNER } = require('./backend');
const H = require('./helpers');

/** Another photo, to replace a Banner with: the site's storefront photo, 480 × 640. */
const STOREFRONT = path.resolve(__dirname, '..', 'assets', 'img', 'storefront.webp');

const ADMIN = '/admin/';

const section = page => page.getByRole('region', { name: 'Специални вечери' });
const form = page => section(page).getByRole('form', { name: /специална вечер/ });
const list = page => section(page).getByRole('list', { name: /^Вечерите/ });
/** The row of the night whose Bulgarian title is `title`, exactly. */
const row = ({ page, title }) => list(page).getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) });
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });

/** Every Special night, as the backend has it for the admin: by Bulgarian title. */
const stored = backend => backend.callAsAdmin({ path: '/admin/special-nights' });

/** Sign in to the panel on `backend`'s data and open its Special nights section. */
async function openNights({ page, backend }) {
  await H.openPage(page, ADMIN, { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
  await expect(section(page).getByRole('heading', { level: 1 })).toHaveText('Специални вечери');
  await expect(section(page).locator('[aria-busy="true"]')).toHaveCount(0);
}

/** Type a new night into the form: its title and short text in both languages, its Banner and the Banner's words. */
async function fillNight({ page, title, shortText, banner = BANNER, alt }) {
  const f = form(page);
  await f.getByLabel('Заглавие на български').fill(title.bg);
  await f.getByLabel('Заглавие на английски').fill(title.en);
  await f.getByLabel('Кратък текст на български').fill(shortText.bg);
  await f.getByLabel('Кратък текст на английски').fill(shortText.en);
  await f.getByLabel('Банер', { exact: true }).setInputFiles(banner);
  await f.getByLabel('Описание на банера на български').fill(alt.bg);
  await f.getByLabel('Описание на банера на английски').fill(alt.en);
}

const HALLOWEEN = {
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: { bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' },
  alt: { bg: 'Тикви и свещи на бара', en: 'Pumpkins and candles on the bar' }
};

test.describe('the admin panel: Special nights', () => {
  test('an admin adds a night with its Banner, changes its title, duplicates it and deletes the copy; the original keeps its Banner', async ({ page, privateBackend }) => {
    await openNights({ page, backend: privateBackend });
    await expect(section(page).getByText('Още няма.')).toBeVisible();
    // the line the panel answers in is there before its first answer: a screen reader only hears a change to a live
    // region it already knew of
    await expect(section(page).getByRole('status')).toHaveText('');

    // add it, with its Banner, in one Save
    await expect(form(page)).toHaveAccessibleName('Нова специална вечер');
    await fillNight({ page, ...HALLOWEEN });
    // the Banner as it will be seen: whole
    await expect(form(page).getByRole('img', { name: 'Банерът, както ще се вижда' })).toBeVisible();
    await form(page).getByRole('button', { name: 'Добави вечерта' }).click();
    await expect(said({ page, text: 'Вечерта е добавена.' })).toBeVisible();
    await expect(form(page), 'ready for the next one').toHaveAccessibleName('Нова специална вечер');
    const [added, ...more] = await stored(privateBackend);
    expect(more).toEqual([]);
    expect(added).toMatchObject({ title: HALLOWEEN.title, shortText: HALLOWEEN.shortText, banner: { width: 1200, height: 630, alt: HALLOWEEN.alt } });
    // its row: the title in both languages, and its Banner as a thumbnail
    const halloween = row({ page, title: 'Хелоуин' });
    await expect(halloween).toContainText('Halloween');
    await expect(halloween.getByRole('img', { name: HALLOWEEN.alt.bg })).toHaveAttribute('src', `${privateBackend.url}/${added.banner.path}`);

    // change its title; the Banner stays as it is
    await halloween.getByRole('button', { name: 'Промени' }).click();
    await expect(form(page)).toHaveAccessibleName('Промяна на специална вечер');
    await expect(form(page).getByLabel('Заглавие на български')).toHaveValue('Хелоуин');
    await expect(form(page).getByLabel('Описание на банера на английски')).toHaveValue(HALLOWEEN.alt.en);
    await expect(form(page).getByRole('img', { name: 'Банерът, както ще се вижда' })).toHaveAttribute('src', `${privateBackend.url}/${added.banner.path}`);
    await form(page).getByLabel('Заглавие на български').fill('Хелоуин 2026');
    await form(page).getByLabel('Заглавие на английски').fill('Halloween 2026');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();
    const renamed = { ...added, title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' } };
    expect(await stored(privateBackend)).toEqual([renamed]);

    // duplicate it: a copy, with a Banner file of its own
    await row({ page, title: 'Хелоуин 2026' }).getByRole('button', { name: 'Дублирай' }).click();
    await expect(said({ page, text: 'Копието е добавено: „Хелоуин 2026 (копие)“.' })).toBeVisible();
    await expect(list(page).getByRole('listitem')).toHaveCount(2);
    const copy = (await stored(privateBackend)).find(night => night.id !== added.id);
    expect(copy).toMatchObject({ title: { bg: 'Хелоуин 2026 (копие)', en: 'Halloween 2026 (copy)' }, shortText: HALLOWEEN.shortText });
    expect(copy.banner.path, 'a file of its own').not.toBe(added.banner.path);

    // delete the copy
    await row({ page, title: 'Хелоуин 2026 (копие)' }).getByRole('button', { name: 'Изтрий' }).click();
    const ask = page.getByRole('dialog', { name: 'Изтриване' });
    await expect(ask).toContainText('Да изтрия ли „Хелоуин 2026 (копие)“?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Вечерта е изтрита.' })).toBeVisible();
    await expect(list(page).getByRole('listitem')).toHaveCount(1);
    expect(await stored(privateBackend), 'the original, its Banner the same file').toEqual([renamed]);
    expect((await page.request.get(`${privateBackend.url}/${added.banner.path}`)).status(), 'its Banner is still served').toBe(200);
    await page.reload();
    const thumbnail = row({ page, title: 'Хелоуин 2026' }).getByRole('img', { name: HALLOWEEN.alt.bg });
    await expect.poll(() => thumbnail.evaluate(img => img.complete && img.naturalWidth > 0), { message: 'its thumbnail loads' }).toBe(true);
  });

  test('a new Banner replaces the old one in one Save; a night with no short text is kept without one', async ({ page, privateBackend }) => {
    const party = await privateBackend.addSpecialNight({ title: { bg: 'Парти животни', en: 'Party Animals' } });
    await openNights({ page, backend: privateBackend });
    await row({ page, title: 'Парти животни' }).getByRole('button', { name: 'Промени' }).click();
    await expect(form(page).getByLabel('Кратък текст на български')).toHaveValue('');
    await form(page).getByLabel('Банер', { exact: true }).setInputFiles(STOREFRONT);
    await form(page).getByLabel('Описание на банера на български').fill('Входът на бара');
    await form(page).getByLabel('Описание на банера на английски').fill('The way in to the bar');
    await form(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Вечерта е запазена.' })).toBeVisible();

    const [saved] = await stored(privateBackend);
    expect(saved).toMatchObject({ id: party.id, shortText: null, banner: { width: 480, height: 640, alt: { en: 'The way in to the bar' } } });
    expect(saved.banner.path, 'a new file').not.toBe(party.banner.path);
    expect((await page.request.get(`${privateBackend.url}/${party.banner.path}`)).status(), 'the old one is gone').toBe(404);
    await expect(row({ page, title: 'Парти животни' }).getByRole('img', { name: 'Входът на бара' })).toHaveAttribute('src', `${privateBackend.url}/${saved.banner.path}`);
  });

  test('at 375 px: what is missing is named under its field before anything is sent, a Banner the backend refuses under the Banner, nothing runs off the side, and the axe scan passes', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openNights({ page, backend: privateBackend });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'no sideways scroll').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    const f = form(page);
    await f.getByLabel('Кратък текст на български').fill('DJ от 22:00');
    await f.getByRole('button', { name: 'Добави вечерта' }).click();
    await expect(f.getByLabel('Заглавие на български')).toHaveAccessibleDescription('Напиши заглавието на български.');
    await expect(f.getByLabel('Заглавие на български')).toBeFocused();
    await expect(f.getByLabel('Заглавие на английски')).toHaveAccessibleDescription('Напиши заглавието на английски.');
    await expect(f.getByLabel('Кратък текст на английски')).toHaveAccessibleDescription(/Напиши краткия текст и на английски, или изтрий и двата\.$/);
    // a new night comes with its Banner
    await expect(f.getByLabel('Банер', { exact: true })).toHaveAccessibleDescription(/Избери банер: JPEG, PNG или WebP, до 10 MB\.$/);
    expect(await stored(privateBackend), 'nothing added').toEqual([]);
    expect(await fits(), 'no sideways scroll with the errors showing').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    // a file named as a JPEG, which is none
    await fillNight({ page, ...HALLOWEEN, banner: { name: 'banner.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a JPEG') } });
    await f.getByRole('button', { name: 'Добави вечерта' }).click();
    await expect(f.getByLabel('Банер', { exact: true })).toHaveAccessibleDescription(/Банерът трябва да е JPEG, PNG или WebP\.$/);
    await expect(f, 'still a new one').toHaveAccessibleName('Нова специална вечер');
    expect(await stored(privateBackend), 'nothing added').toEqual([]);

    await f.getByLabel('Банер', { exact: true }).setInputFiles(BANNER);
    await f.getByRole('button', { name: 'Добави вечерта' }).click();
    await expect(said({ page, text: 'Вечерта е добавена.' })).toBeVisible();
    expect(await stored(privateBackend), 'added once').toHaveLength(1);

    await row({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    await expect(f.getByRole('img', { name: 'Банерът, както ще се вижда' })).toBeVisible();
    expect(await fits(), 'no sideways scroll while changing one').toBe(true);
    await H.expectNoSeriousA11yViolations(page);
  });
});

test.describe('the guest site', () => {
  for (const lang of ['bg', 'en']) {
    const menu = H.page(lang, 'menu');
    test(`${menu.name}: a Special night kept in the admin panel changes nothing: the regular menu, and its Banner never asked for`, async ({ page, privateBackend }) => {
      const night = await privateBackend.addSpecialNight({ title: HALLOWEEN.title, shortText: HALLOWEEN.shortText });
      const asked = [];
      page.on('request', r => { if (r.url().includes(night.banner.path)) asked.push(r.url()); });
      await H.openPage(page, menu.path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(lang === 'bg' ? 'Меню' : 'Menu');
      await expect(page.getByText(HALLOWEEN.title[lang], { exact: false })).toHaveCount(0);
      expect(asked).toEqual([]);
    });
  }
});
