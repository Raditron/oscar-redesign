// #67 The admin panel's Happy hour tab (slice 2 of #65): the switch, each weekday's own window, the main percentage, the
// note, and a percentage per category and per drink, all saved at once through PUT /admin/happy-hour. Each test runs on a
// backend of its own (the privateBackend fixture, tests/backend.js) and reads the public answer (GET /public/happy-hour)
// to see what a guest's page would be told.
const { test, expect } = require('./backend');
const H = require('./helpers');

const SAVED = 'Промените са запазени. Сайтът ги показва от следващото отваряне на страница.';
const DAYS = { monday: 'Понеделник', tuesday: 'Вторник', wednesday: 'Сряда', thursday: 'Четвъртък', friday: 'Петък', saturday: 'Събота', sunday: 'Неделя' };
const WINDOW_SAYS = 'Началото трябва да е преди края. Час преди 12:00 е след полунощ: 18:00–20:00 и 23:00–01:00 са наред, 10:00–12:00 не е.';

/** The Happy hour tab on `backend`, signed in (again only when the tab's session has ended), loaded. */
async function openHappyHour({ page, backend }) {
  await H.openPage(page, '/admin/#happy-hour', { backend: backend.url });
  const section = page.getByRole('region', { name: 'Happy hour' });
  await expect(section.or(page.getByRole('form', { name: 'Вход' }))).toBeVisible();
  if (!(await section.isVisible())) await H.signIn({ page, password: backend.password });
  await expect(section).toBeVisible();
  await expect(section.getByRole('checkbox', { name: 'Happy hour е включен' })).toBeVisible();
  return section;
}
/** The same tab again, from the page's start: the session is kept for the tab, so it loads at once. */
async function reopen({ page, section }) {
  await page.reload();
  await expect(section.getByRole('checkbox', { name: 'Happy hour е включен' })).toBeVisible();
  return section;
}
const day = ({ section, key }) => section.getByRole('group', { name: DAYS[key] });
const save = section => section.getByRole('button', { name: 'Запази' }).click();
/** A group's percentage box, by the group's name; a drink's, by its name (its group folded open first). */
const box = ({ section, name }) => section.getByRole('textbox', { name: `${name} %`, exact: true });
const toggle = ({ section, name }) => section.getByRole('button', { name: new RegExp(`^${name}`) });
const mainBox = section => section.getByLabel('Основна отстъпка, %');
/** What a guest's page is told: GET /public/happy-hour. */
const publicRead = async ({ request, backend }) => (await request.get(`${backend.url}/public/happy-hour`)).json();
/** Every PUT the page sends, as its JSON body. */
const watchSaves = page => {
  const sent = [];
  page.on('request', req => { if (req.method() === 'PUT' && req.url().endsWith('/admin/happy-hour')) sent.push(req.postDataJSON()); });
  return sent;
};

test.describe('the Happy hour tab', () => {
  test('it sits after Заведение in the nav, and shows what the bar keeps: on, every night 18:00–20:00, 50 %, with each box saying what it follows', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    const links = await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link').allTextContents();
    expect(links.slice(1, 3)).toEqual(['Заведение', 'Happy hour']);
    await expect(page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Happy hour' })).toHaveAttribute('aria-current', 'page');

    await expect(section.getByRole('checkbox', { name: 'Happy hour е включен' })).toBeChecked();
    for (const key of Object.keys(DAYS)) {
      await expect(day({ section, key }).getByRole('checkbox', { name: 'Има happy hour' })).toBeChecked();
      await expect(day({ section, key }).getByLabel('От')).toHaveValue('18:00');
      await expect(day({ section, key }).getByLabel('До')).toHaveValue('20:00');
    }
    await expect(mainBox(section)).toHaveValue('50');
    await expect(section.getByLabel('Бележка на български')).toHaveValue('');
    await expect(section.getByText('Час преди 12:00 е след полунощ: 23:00–01:00 е до един през нощта.')).toBeVisible();
    await expect(section.getByText('Празно = като горе. 0 = не участва.')).toBeVisible();

    // the groups as the menu has them: the two cocktail groups, then each Section's categories; all empty, all following the main one
    const names = await section.locator('.ad-hh-name').allTextContents();
    expect(names.slice(0, 3)).toEqual(['Авторски коктейли', 'Класически коктейли', 'Шотове']);
    expect(names).toContain('Сетове');
    for (const name of ['Авторски коктейли', 'Класически коктейли', 'Шотове']) {
      await expect(box({ section, name })).toHaveValue('');
      await expect(box({ section, name })).toHaveAttribute('placeholder', '50 — като горе');
    }
    // folded shut until asked
    await expect(box({ section, name: 'Adios' })).toHaveCount(0);
    await toggle({ section, name: 'Шотове' }).click();
    await expect(toggle({ section, name: 'Шотове' })).toHaveAttribute('aria-expanded', 'true');
    await expect(box({ section, name: 'Adios' })).toHaveAttribute('placeholder', '50 — като горе');
  });

  test('signed in on another tab, nothing of it is fetched until its tab is chosen', async ({ page, privateBackend }) => {
    const asked = [];
    page.on('request', req => { if (/\/admin\/(happy-hour|sections|categories|cocktails)$/.test(req.url()) && req.method() === 'GET') asked.push(new URL(req.url()).pathname); });
    await H.openPage(page, '/admin/#events', { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });
    await expect(page.getByRole('region', { name: 'Събития' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Категории' })).toBeHidden();
    await expect.poll(() => asked.includes('/admin/categories') || asked.includes('/admin/cocktails')).toBe(true);
    expect(asked, 'what the other sections fetched').not.toContain('/admin/happy-hour');
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Happy hour' }).click();
    const section = page.getByRole('region', { name: 'Happy hour' });
    await expect(mainBox(section)).toHaveValue('50');
    await expect(box({ section, name: 'Шотове' })).toBeVisible();
    expect(asked).toContain('/admin/happy-hour');
  });

  test('the placeholders follow the main percentage, and a group\'s own, as they are typed', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await toggle({ section, name: 'Шотове' }).click();
    await mainBox(section).fill('40');
    await expect(box({ section, name: 'Шотове' })).toHaveAttribute('placeholder', '40 — като горе');
    await expect(box({ section, name: 'Adios' })).toHaveAttribute('placeholder', '40 — като горе');
    await box({ section, name: 'Шотове' }).fill('25');
    await expect(box({ section, name: 'Adios' })).toHaveAttribute('placeholder', '25 — като горе');
    await expect(box({ section, name: 'Сетове' })).toHaveAttribute('placeholder', '40 — като горе');
    await box({ section, name: 'Шотове' }).fill('0');
    await expect(box({ section, name: 'Adios' })).toHaveAttribute('placeholder', 'не участва — като горе');
    // a group says how many of its drinks have a percentage of their own
    await box({ section, name: 'Adios' }).fill('10');
    await expect(toggle({ section, name: 'Шотове' })).toContainText('1 със своя отстъпка');
  });

  test('switched off and saved, the public read says it is off, and the rest is kept', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await section.getByRole('checkbox', { name: 'Happy hour е включен' }).uncheck();
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);
    const read = await publicRead({ request, backend: privateBackend });
    expect(read.on).toBe(false);
    expect(read.week.friday).toEqual({ from: '18:00', to: '20:00' });
    // and it stays off when the panel is opened again
    const again = await reopen({ page, section });
    await expect(again.getByRole('checkbox', { name: 'Happy hour е включен' })).not.toBeChecked();
    await expect(mainBox(again)).toHaveValue('50');
  });

  test('on for Friday 23:00–01:00 alone, saved: the public read says so', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    for (const key of Object.keys(DAYS).filter(k => k !== 'friday')) {
      await day({ section, key }).getByRole('checkbox', { name: 'Има happy hour' }).uncheck();
      // a night with none has its times set aside
      await expect(day({ section, key }).getByLabel('От')).toBeDisabled();
    }
    const friday = day({ section, key: 'friday' });
    await friday.getByLabel('От').fill('23:00');
    await friday.getByLabel('До').fill('01:00');
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);

    const read = await publicRead({ request, backend: privateBackend });
    expect(read.on).toBe(true);
    expect(read.week).toEqual({ monday: null, tuesday: null, wednesday: null, thursday: null, friday: { from: '23:00', to: '01:00' }, saturday: null, sunday: null });
    // the panel shows it as it was saved
    const again = await reopen({ page, section });
    await expect(day({ section: again, key: 'monday' }).getByRole('checkbox', { name: 'Има happy hour' })).not.toBeChecked();
    await expect(day({ section: again, key: 'friday' }).getByLabel('До')).toHaveValue('01:00');
  });

  test('Shots at 0 and one cocktail at 60, saved and reloaded: the boxes show 0 and 60, the others what they follow', async ({ page, request, privateBackend }) => {
    const cocktails = await privateBackend.callAsAdmin({ path: '/admin/cocktails' });
    const signature = cocktails.find(c => c.signature);
    const section = await openHappyHour({ page, backend: privateBackend });
    await box({ section, name: 'Шотове' }).fill('0');
    await toggle({ section, name: 'Авторски коктейли' }).click();
    await box({ section, name: signature.name }).fill('60');
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);

    const read = await publicRead({ request, backend: privateBackend });
    const categories = await privateBackend.callAsAdmin({ path: '/admin/categories' });
    const shots = categories.find(c => c.slug === 'shots');
    expect(read.categories).toEqual({ [shots.id]: 0 });
    expect(read.drinks).toEqual({ [signature.id]: 60 });

    const again = await reopen({ page, section });
    await expect(box({ section: again, name: 'Шотове' })).toHaveValue('0');
    await expect(box({ section: again, name: 'Сетове' })).toHaveValue('');
    await expect(box({ section: again, name: 'Сетове' })).toHaveAttribute('placeholder', '50 — като горе');
    await toggle({ section: again, name: 'Авторски коктейли' }).click();
    await expect(box({ section: again, name: signature.name })).toHaveValue('60');
    const other = cocktails.find(c => c.signature && c.id !== signature.id);
    await expect(box({ section: again, name: other.name })).toHaveValue('');
    await expect(box({ section: again, name: other.name })).toHaveAttribute('placeholder', '50 — като горе');
    // the shots follow Shots' 0: «не участва», and say so
    await toggle({ section: again, name: 'Шотове' }).click();
    await expect(box({ section: again, name: 'Adios' })).toHaveAttribute('placeholder', 'не участва — като горе');
  });

  test('a note in both languages is saved, and one cleared on both goes back to none', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await section.getByLabel('Бележка на български').fill('Само на бара');
    await section.getByLabel('Бележка на английски').fill('At the bar only');
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);
    expect((await publicRead({ request, backend: privateBackend })).note).toEqual({ bg: 'Само на бара', en: 'At the bar only' });
    await section.getByLabel('Бележка на български').fill('');
    await section.getByLabel('Бележка на английски').fill('');
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);
    expect((await publicRead({ request, backend: privateBackend })).note).toBeNull();
  });
});

test.describe('what the panel and the backend refuse', () => {
  test('what is missing or wrong is marked in one go, the first of it gets the focus, and nothing is sent', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    const sent = watchSaves(page);
    await day({ section, key: 'tuesday' }).getByLabel('От').fill('');
    await day({ section, key: 'wednesday' }).getByLabel('До').fill('');
    // a night with none needs no times
    await day({ section, key: 'thursday' }).getByLabel('От').fill('');
    await day({ section, key: 'thursday' }).getByRole('checkbox', { name: 'Има happy hour' }).uncheck();
    await mainBox(section).fill('0');
    await section.getByLabel('Бележка на български').fill('Само на бара');
    await box({ section, name: 'Шотове' }).fill('101');
    await toggle({ section, name: 'Сетове' }).click();
    await box({ section, name: 'Сетове' }).fill('abc');
    await save(section);

    await expect(day({ section, key: 'tuesday' }).getByLabel('От')).toHaveAccessibleDescription('Напиши кога започва, например 18:00.');
    await expect(day({ section, key: 'tuesday' }).getByLabel('От')).toBeFocused();
    await expect(day({ section, key: 'wednesday' }).getByLabel('До')).toHaveAccessibleDescription('Напиши кога свършва, например 20:00, или 01:00 за един през нощта.');
    await expect(day({ section, key: 'thursday' }).getByLabel('От')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(mainBox(section)).toHaveAccessibleDescription(/Напиши отстъпката като цяло число от 1 до 100\.$/);
    await expect(section.getByLabel('Бележка на английски')).toHaveAccessibleDescription(/Напиши бележката на английски, до 200 знака/);
    await expect(section.getByLabel('Бележка на английски')).toHaveAttribute('aria-invalid', 'true');
    await expect(box({ section, name: 'Шотове' })).toHaveAccessibleDescription(/Напиши цяло число от 0 до 100 или остави празно\. 0 = не участва\.$/);
    await expect(box({ section, name: 'Сетове' })).toHaveAttribute('aria-invalid', 'true');
    expect(sent, 'saves sent').toEqual([]);
  });

  test('a window that does not start before it ends is refused next to its day, and nothing is saved', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    const friday = day({ section, key: 'friday' });
    await friday.getByLabel('От').fill('10:00');
    await friday.getByLabel('До').fill('12:00');
    await save(section);
    await expect(friday.getByLabel('От')).toHaveAccessibleDescription(WINDOW_SAYS);
    await expect(friday.getByLabel('От')).toBeFocused();
    // what was typed stays; the bar's happy hour is as it was
    await expect(friday.getByLabel('До')).toHaveValue('12:00');
    expect((await publicRead({ request, backend: privateBackend })).week.friday).toEqual({ from: '18:00', to: '20:00' });
    // 18:00 to 18:00 is not a window either
    await friday.getByLabel('От').fill('18:00');
    await friday.getByLabel('До').fill('18:00');
    await save(section);
    await expect(friday.getByLabel('От')).toHaveAccessibleDescription(WINDOW_SAYS);
    // and one that is fixed saves, the old message gone
    await friday.getByLabel('До').fill('01:00');
    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);
    expect((await publicRead({ request, backend: privateBackend })).week.friday).toEqual({ from: '18:00', to: '01:00' });
  });

  test('a note over 200 characters is refused next to its language, and nothing is saved', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await section.getByLabel('Бележка на български').fill('а'.repeat(201));
    await section.getByLabel('Бележка на английски').fill('fine');
    await save(section);
    await expect(section.getByLabel('Бележка на български')).toHaveAccessibleDescription(/Напиши бележката на двата езика, до 200 знака на всеки, или я изтрий и от двата\.$/);
    await expect(section.getByLabel('Бележка на български')).toBeFocused();
    expect((await publicRead({ request, backend: privateBackend })).note).toBeNull();
    // too long in English: the English box is the one marked
    await section.getByLabel('Бележка на български').fill('кратко');
    await section.getByLabel('Бележка на английски').fill('a'.repeat(201));
    await save(section);
    await expect(section.getByLabel('Бележка на английски')).toBeFocused();
  });

  test('a refusal of a drink opens its group, and the message stands next to its box', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    const shots = (await privateBackend.callAsAdmin({ path: '/admin/categories' })).find(c => c.slug === 'shots');
    const adios = shots.items.find(i => i.name.en === 'Adios');
    // the panel itself never sends a percentage the backend would refuse, so the backend's answer is played back
    await page.route(`${privateBackend.url}/admin/happy-hour`, route => (route.request().method() === 'PUT'
      ? route.fulfill({
        status: 400, headers: { 'Access-Control-Allow-Origin': '*' },
        json: { code: 'VALIDATION_FAILED', message: 'x', details: [{ field: `drinks.${adios.id}`, message: 'x' }] }
      })
      : route.continue()));
    await expect(toggle({ section, name: 'Шотове' })).toHaveAttribute('aria-expanded', 'false');
    await save(section);
    await expect(toggle({ section, name: 'Шотове' })).toHaveAttribute('aria-expanded', 'true');
    await expect(box({ section, name: 'Adios' })).toBeFocused();
    await expect(box({ section, name: 'Adios' })).toHaveAccessibleDescription(/Напиши цяло число от 0 до 100/);
  });

  test('an answer that is not a refusal of a field is said under the form, and what was typed stays', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await page.route(`${privateBackend.url}/admin/happy-hour`, route => (route.request().method() === 'PUT'
      ? route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL', message: 'x' } })
      : route.continue()));
    await mainBox(section).fill('35');
    await save(section);
    await expect(section.getByRole('alert').filter({ hasText: 'Не е запазено' })).toHaveText('Не е запазено: сървърът отказа. Опитай пак след малко.');
    await expect(mainBox(section)).toHaveValue('35');
  });
});

test.describe('the soft warning by a night the bar is closed (it never stops a save)', () => {
  test('a window past closing, or on a closed night, is warned of, and saves all the same', async ({ page, request, privateBackend }) => {
    const venue = await privateBackend.callAsAdmin({ path: '/admin/venue-settings' });
    venue.weeklySchedule.tuesday = null;
    await privateBackend.callAsAdmin({ method: 'PUT', path: '/admin/venue-settings', body: venue });
    const section = await openHappyHour({ page, backend: privateBackend });
    const warning = key => day({ section, key }).locator('.ad-hh-warn');

    // the seeded 18:00–20:00 is inside Monday's hours (18:00–23:30): no warning; Tuesday is closed
    await expect(warning('monday')).toHaveText('');
    await expect(warning('tuesday')).toContainText('във вторник заведението е затворено');
    await expect(day({ section, key: 'tuesday' })).toHaveAccessibleDescription(/затворено/);
    // Sunday closes at 23:30: a window to 23:45 reaches past it, one that ends by it doesn't
    const sunday = day({ section, key: 'sunday' });
    await sunday.getByLabel('От').fill('22:00');
    await sunday.getByLabel('До').fill('23:45');
    await expect(warning('sunday')).toContainText('заведението работи 18:00–23:30');
    await sunday.getByLabel('До').fill('23:30');
    await expect(warning('sunday')).toHaveText('');
    // Friday closes at 03:00, so 23:00–01:00 is inside; 23:00–04:00 reaches past
    await day({ section, key: 'friday' }).getByLabel('От').fill('23:00');
    await day({ section, key: 'friday' }).getByLabel('До').fill('01:00');
    await expect(warning('friday')).toHaveText('');
    await day({ section, key: 'friday' }).getByLabel('До').fill('04:00');
    await expect(warning('friday')).toContainText('заведението работи 18:00–03:00');
    // a night with none has no warning, even on a closed night
    await day({ section, key: 'tuesday' }).getByRole('checkbox', { name: 'Има happy hour' }).uncheck();
    await expect(warning('tuesday')).toHaveText('');
    await day({ section, key: 'tuesday' }).getByRole('checkbox', { name: 'Има happy hour' }).check();
    await expect(warning('tuesday')).toContainText('затворено');

    await save(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);
    const read = await publicRead({ request, backend: privateBackend });
    expect(read.week.tuesday).toEqual({ from: '18:00', to: '20:00' });
    expect(read.week.friday).toEqual({ from: '23:00', to: '04:00' });
  });
});

test.describe('the groups follow the menu', () => {
  test('a category added meanwhile is there on coming back to the tab, with what was typed kept; a hidden drink is listed too', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await mainBox(section).fill('35');
    await box({ section, name: 'Шотове' }).fill('20');
    const shots = (await privateBackend.callAsAdmin({ path: '/admin/categories' })).find(c => c.slug === 'shots');
    const { id, ...body } = shots;
    await privateBackend.callAsAdmin({
      method: 'PUT', path: `/admin/categories/${id}`,
      body: { ...body, items: body.items.map(i => (i.name.en === 'Adios' ? { ...i, hidden: true } : i)) }
    });
    await privateBackend.callAsAdmin({
      method: 'POST', path: '/admin/categories',
      body: { slug: 'tea', section: shots.section, name: { bg: 'Чайове', en: 'Teas' }, servingSize: null, position: 9, items: [] }
    });
    await expect(box({ section, name: 'Чайове' })).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Заведение' }).click();
    await expect(page.getByRole('region', { name: 'Заведение' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Happy hour' }).click();

    await expect(box({ section, name: 'Чайове' })).toBeVisible();
    await expect(mainBox(section)).toHaveValue('35');
    await expect(box({ section, name: 'Шотове' })).toHaveValue('20');
    await expect(box({ section, name: 'Чайове' })).toHaveAttribute('placeholder', '35 — като горе');
    await toggle({ section, name: 'Шотове' }).click();
    await expect(box({ section, name: 'Adios (скрита)' })).toBeVisible();
  });

  test('a failed load leaves no form to overwrite the happy hour with, and «Опитай пак» loads it', async ({ page, privateBackend }) => {
    let fail = true;
    await page.route(`${privateBackend.url}/admin/happy-hour`, route => (fail && route.request().method() === 'GET'
      ? route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL', message: 'x' } })
      : route.continue()));
    await H.openPage(page, '/admin/#happy-hour', { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });
    const section = page.getByRole('region', { name: 'Happy hour' });
    await expect(section.getByRole('alert').filter({ hasText: 'не се зареди' })).toHaveText('Happy hour не се зареди: сървърът отказа. Опитай пак след малко.');
    await expect(section.getByRole('button', { name: 'Запази' })).toBeHidden();
    fail = false;
    await section.getByRole('button', { name: 'Опитай пак' }).click();
    await expect(mainBox(section)).toHaveValue('50');
    await expect(page.locator('#happy-hour-load-err')).toHaveText('');
  });

  test('signing out leaves nothing of the form on screen', async ({ page, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    await expect(mainBox(section)).toHaveValue('50');
    await page.getByRole('button', { name: 'Изход' }).click();
    await expect(page.getByRole('form', { name: 'Вход' })).toBeVisible();
    await expect(page.locator('#happy-hour-form').getByLabel('Основна отстъпка, %')).toHaveValue('');
    await expect(page.locator('#hh-groups').locator('.ad-hh-group')).toHaveCount(0);
  });
});

test.describe('the tab for everyone', () => {
  test('at 375 px nothing runs off the side, and the tab passes the axe scan, its groups open and its messages showing too', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const section = await openHappyHour({ page, backend: privateBackend });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'no sideways scroll').toBe(true);
    await H.expectNoSeriousA11yViolations(page);

    await toggle({ section, name: 'Шотове' }).click();
    await toggle({ section, name: 'Авторски коктейли' }).click();
    await box({ section, name: 'Шотове' }).fill('0');
    await expect(box({ section, name: 'Adios' })).toHaveAttribute('placeholder', 'не участва — като горе');
    await day({ section, key: 'sunday' }).getByLabel('До').fill('23:59');   // a window past closing: the soft warning shows
    await day({ section, key: 'monday' }).getByLabel('От').fill('');
    await mainBox(section).fill('');
    await box({ section, name: 'Adios' }).fill('200');
    await save(section);
    await expect(mainBox(section)).toHaveAttribute('aria-invalid', 'true');
    await expect(day({ section, key: 'sunday' }).locator('.ad-hh-warn')).not.toHaveText('');
    expect(await fits(), 'no sideways scroll with the groups open and the messages showing').toBe(true);
    for (const target of [day({ section, key: 'sunday' }).getByLabel('До'), box({ section, name: 'Adios' }), mainBox(section), section.getByRole('button', { name: 'Запази' })]) {
      const b = await target.boundingBox();
      expect(b.x + b.width, 'ends on screen').toBeLessThanOrEqual(375);
    }
    await H.expectNoSeriousA11yViolations(page);
  });

  test('keyboard alone fills it in and saves it', async ({ page, request, privateBackend }) => {
    const section = await openHappyHour({ page, backend: privateBackend });
    const shots = (await privateBackend.callAsAdmin({ path: '/admin/categories' })).find(c => c.slug === 'shots');
    const adios = shots.items.find(i => i.name.en === 'Adios');
    /** Tab until `target` has the focus. */
    const tabTo = async target => {
      const handle = await target.elementHandle();
      for (let i = 0; i < 200; i++) {
        await page.keyboard.press('Tab');
        if (await page.evaluate(el => el === document.activeElement, handle)) return;
      }
      throw new Error('the focus never reached it by Tab');
    };
    await section.getByRole('checkbox', { name: 'Happy hour е включен' }).focus();
    // the week: every night but Friday off by Space on its box (the time boxes are left as they are: their hours, minutes and AM/PM
    // are three stops each, and headless Chromium takes typed digits there unevenly)
    for (const key of Object.keys(DAYS).filter(k => k !== 'friday')) {
      await tabTo(day({ section, key }).getByRole('checkbox', { name: 'Има happy hour' }));
      await page.keyboard.press('Space');
    }
    await tabTo(mainBox(section));
    await page.keyboard.type('40');
    await page.keyboard.press('Tab');   // the note's two boxes are skipped
    await tabTo(toggle({ section, name: 'Шотове' }));
    await page.keyboard.press('Enter');   // the group's button: folds it open
    await expect(toggle({ section, name: 'Шотове' })).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await page.keyboard.type('0');   // its percentage, the next stop
    await tabTo(box({ section, name: 'Adios' }));
    await page.keyboard.type('75');
    await tabTo(section.getByRole('button', { name: 'Запази' }));
    await page.keyboard.press('Enter');
    await expect(section.getByRole('status')).toHaveText(SAVED);

    const read = await publicRead({ request, backend: privateBackend });
    expect(read.week).toEqual({ monday: null, tuesday: null, wednesday: null, thursday: null, friday: { from: '18:00', to: '20:00' }, saturday: null, sunday: null });
    expect(read.discountPercent).toBe(40);
    expect(read.categories).toEqual({ [shots.id]: 0 });
    expect(read.drinks).toEqual({ [adios.id]: 75 });
  });
});
