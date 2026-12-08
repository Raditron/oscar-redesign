// #62 The Sections of the menu are a list the Admin keeps (#60). In the admin panel they sit at the top of the
// Categories section, as «Раздели на менюто»: an Admin adds one, edits its name, description (both languages or
// neither), slug and look (Списък / Акордеон), moves it and deletes it. One that holds a Category isn't deleted: the
// panel says which Categories are in it. The category form's «Раздел» offers the Sections in their order, and the
// Categories are listed under their Section's name; both follow every change at once. The Special night's category
// picker groups the Categories under their Sections' current names. The panel speaks Bulgarian only.
//
// Every test changes content, so each runs against a backend of its own (the privateBackend fixture, tests/backend.js).
// Every backend starts with the three Sections the menu had before (#61).
const { test, expect } = require('./backend');
const H = require('./helpers');

/* the Categories section, its panel of Sections, and the category form below it */
const section = page => page.getByRole('region', { name: 'Категории' });
const listOfSections = page => section(page).getByRole('list', { name: /^Раздели на менюто/ });
const sectionForm = page => section(page).getByRole('form', { name: /раздел$/ });
/** The row of the Section called `name` (its Bulgarian name), found by its «Промени», which names it. */
const sectionRow = ({ page, name }) => listOfSections(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: `Промени „${name}“` }) });
/** What the Categories section says came of a change: its status line that holds `text`. */
const said = ({ page, text }) => section(page).getByRole('status').filter({ hasText: text });
const categoryForm = page => section(page).getByRole('form', { name: /категория/ });
/** The list of the Categories in the Section called `name`, labelled by that name. */
const categoryList = ({ page, name }) => section(page).getByRole('list', { name, exact: true });
/** The Sections' names over the lists of Categories, in their order. */
const listHeadings = page => section(page).locator('#category-lists').getByRole('heading', { level: 2 });
/** What the category form's «Раздел» offers, in its order. */
const offered = page => categoryForm(page).getByLabel('Раздел', { exact: true }).locator('option').allTextContents();

/** Each row of the list starts with the Section's names, Bulgarian then English. */
const rowsFor = names => names.map(([bg, en]) => new RegExp(`^${bg}\\s*${en}`));
const STARTING_ROWS = [['Шотове', 'Shots'], ['Сетове', 'Sets'], ['Спиртни напитки', 'Spirits']];
const STARTING_NAMES = STARTING_ROWS.map(([bg]) => bg);

const NUTS = { slug: 'nuts', name: { bg: 'Ядки', en: 'Nuts' }, description: { bg: 'Към бирата.', en: 'With your beer.' }, look: 'list' };

const storedSections = backend => backend.callAsAdmin({ path: '/admin/sections' });
const storedCategories = backend => backend.callAsAdmin({ path: '/admin/categories' });
/** A Category of one item, as the admin panel sends one, in the Section with id `section`. */
const oneItemCategory = ({ slug, bg, en, section: id, position = 1 }) => ({
  slug, section: id, name: { bg, en }, servingSize: null, position,
  items: [{ id: null, name: { bg: `${bg} 100 g`, en: `${en} 100 g` }, note: null, price: 400, hidden: false }]
});

/** Sign in on `backend`, open the Categories section, and wait for its Sections (`sections` of them) and lists. */
async function openCategories({ page, backend, sections = 3 }) {
  await H.openPage(page, '/admin/', { backend: backend.url });
  await H.signIn({ page, password: backend.password });
  await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Категории' }).click();
  await expect(listOfSections(page).getByRole('listitem')).toHaveCount(sections);
  await expect(categoryList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).not.toHaveCount(0);
}

test.describe('the admin panel: the Sections of the menu', () => {
  test('an Admin adds «Ядки», a List with a description; the category form offers it at once, and a category made in it is listed under it', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    await expect(sectionRow({ page, name: 'Шотове' })).toContainText('Списък · #shots · 1 категория');
    await expect(sectionRow({ page, name: 'Спиртни напитки' })).toContainText('Акордеон · #spirits · 10 категории');
    expect(await offered(page)).toEqual(STARTING_NAMES);
    await expect(listHeadings(page)).toHaveText(STARTING_NAMES);

    // nothing is sent without both names; a description in one language only is marked
    const f = sectionForm(page);
    await expect(f).toHaveAccessibleName('Нов раздел');
    await expect(f.getByLabel('Адрес в менюто')).toHaveAccessibleDescription(/Ако го смениш, старите връзки към раздела спират да работят\./);
    await f.getByLabel('Описание на български').fill(NUTS.description.bg);
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(f.getByLabel('Име на български')).toHaveAccessibleDescription('Напиши името на български.');
    await expect(f.getByLabel('Име на английски')).toHaveAccessibleDescription('Напиши името на английски.');
    await expect(f.getByLabel('Описание на английски')).toHaveAccessibleDescription(/Напиши описанието и на английски, или изтрий и двете\.$/);
    await expect(f.getByLabel('Име на български')).toBeFocused();
    expect(await storedSections(privateBackend)).toHaveLength(3);

    await f.getByLabel('Име на български').fill(NUTS.name.bg);
    await f.getByLabel('Име на английски').fill(NUTS.name.en);
    // the slug follows the English name, as a category's does
    await expect(f.getByLabel('Адрес в менюто')).toHaveValue('nuts');
    await f.getByLabel('Описание на английски').fill(NUTS.description.en);
    await expect(f.getByRole('radio', { name: 'Списък' })).toBeChecked();
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(said({ page, text: 'Разделът е добавен.' })).toBeVisible();
    await expect(f).toHaveAccessibleName('Нов раздел');
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor([...STARTING_ROWS, ['Ядки', 'Nuts']]));
    await expect(sectionRow({ page, name: 'Ядки' })).toContainText('Списък · #nuts · Без категории: менюто не го показва.');
    const nuts = (await storedSections(privateBackend)).at(-1);
    expect(nuts).toMatchObject({ ...NUTS, position: 4 });
    // the form offers it at once, last, and the lists have a place for it
    expect(await offered(page)).toEqual([...STARTING_NAMES, 'Ядки']);
    await expect(listHeadings(page)).toHaveText([...STARTING_NAMES, 'Ядки']);
    await H.expectNoSeriousA11yViolations(page);

    // a category in it
    const own = categoryForm(page).getByRole('group', { name: 'Категорията' });
    await own.getByLabel('Раздел', { exact: true }).selectOption({ label: 'Ядки' });
    await own.getByLabel('Име на български').fill('Ядки');
    await own.getByLabel('Име на английски').fill('Nuts');
    await categoryForm(page).getByRole('button', { name: 'Добави ред' }).click();
    const item = categoryForm(page).getByRole('group', { name: '1. нов ред' });
    await item.getByLabel('Име на английски').fill('Almonds');
    await item.getByLabel('Цена, €').fill('4');
    await item.getByLabel('Име на български').fill('Бадеми');
    await categoryForm(page).getByRole('button', { name: 'Добави категория' }).click();
    await expect(said({ page, text: 'Категорията е добавена.' })).toBeVisible();
    // its slug is its Section's, so the menu page gives the id to the Section: its row shows no address of its own
    await expect(categoryList({ page, name: 'Ядки' }).getByRole('listitem')).toHaveText([/^Ядки\s*Nuts\s*1 ред/]);
    await expect(categoryList({ page, name: 'Ядки' }).getByRole('listitem')).not.toContainText('#');
    await expect(sectionRow({ page, name: 'Ядки' })).toContainText('Списък · #nuts · 1 категория');
    expect((await storedCategories(privateBackend)).find(c => c.slug === 'nuts')).toMatchObject({ section: nuts.id, position: 1 });
  });
  test('a Section renamed, described, given another look and moved: the form, «Раздел» and the lists follow at once, and all of it is there after a reload', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    // the Sets' one category has its Section's slug: its row shows no address of its own
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).toContainText(['2 реда']);
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).not.toContainText('#');

    await sectionRow({ page, name: 'Сетове' }).getByRole('button', { name: 'Промени' }).click();
    const f = sectionForm(page);
    await expect(f).toHaveAccessibleName('Промяна на раздел');
    await expect(f.getByLabel('Име на български')).toHaveValue('Сетове');
    await expect(f.getByLabel('Име на английски')).toHaveValue('Sets');
    await expect(f.getByLabel('Описание на български')).toHaveValue('');
    await expect(f.getByLabel('Адрес в менюто')).toHaveValue('sets');
    await expect(f.getByRole('radio', { name: 'Списък' })).toBeChecked();
    await expect(f.getByLabel('Име на български')).toBeFocused();
    await f.getByLabel('Име на български').fill('Комплекти');
    await f.getByLabel('Име на английски').fill('Shot sets');
    await expect(f.getByLabel('Адрес в менюто'), 'a slug of its own stays as it is').toHaveValue('sets');
    await f.getByLabel('Описание на български').fill('По шест шота, за масата.');
    await f.getByLabel('Описание на английски').fill('Six shots, for the table.');
    await f.getByRole('radio', { name: 'Акордеон' }).check();
    await f.getByRole('button', { name: 'Запази раздела' }).click();
    await expect(said({ page, text: 'Разделът е запазен.' })).toBeVisible();
    await expect(f).toHaveAccessibleName('Нов раздел');
    await expect(sectionRow({ page, name: 'Комплекти' })).toContainText('Акордеон · #sets · 1 категория');
    expect(await offered(page)).toEqual(['Шотове', 'Комплекти', 'Спиртни напитки']);
    await expect(listHeadings(page)).toHaveText(['Шотове', 'Комплекти', 'Спиртни напитки']);
    // its category is listed under its new name
    await expect(categoryList({ page, name: 'Комплекти' }).getByRole('listitem')).toContainText(['2 реда']);

    // the spirits one place up, before the sets
    await sectionRow({ page, name: 'Спиртни напитки' }).getByRole('button', { name: 'По-нагоре: „Спиртни напитки“' }).click();
    await expect(said({ page, text: 'Подредбата на разделите е запазена.' })).toBeVisible();
    await expect(sectionRow({ page, name: 'Спиртни напитки' }).getByRole('button', { name: 'По-нагоре: „Спиртни напитки“' }), 'the keyboard goes on from the same arrow').toBeFocused();
    const order = [['Шотове', 'Shots'], ['Спиртни напитки', 'Spirits'], ['Комплекти', 'Shot sets']];
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor(order));
    // the first can't go up, the last can't go down
    await expect(listOfSections(page).getByRole('listitem').first().getByRole('button', { name: /^По-нагоре/ })).toBeDisabled();
    await expect(listOfSections(page).getByRole('listitem').last().getByRole('button', { name: /^По-надолу/ })).toBeDisabled();
    expect(await offered(page)).toEqual(order.map(([bg]) => bg));
    await expect(listHeadings(page)).toHaveText(order.map(([bg]) => bg));

    await page.reload();
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor(order));
    await expect(categoryList({ page, name: 'Комплекти' }).getByRole('listitem')).toContainText(['2 реда']);
    await expect(listHeadings(page)).toHaveText(order.map(([bg]) => bg));
    await sectionRow({ page, name: 'Комплекти' }).getByRole('button', { name: 'Промени' }).click();
    await expect(f.getByLabel('Описание на български')).toHaveValue('По шест шота, за масата.');
    await expect(f.getByLabel('Описание на английски')).toHaveValue('Six shots, for the table.');
    await expect(f.getByRole('radio', { name: 'Акордеон' })).toBeChecked();
    expect((await storedSections(privateBackend)).map(({ id, slug, name, description, look, position }) => [position, id, slug, name.bg, name.en, description, look])).toEqual([
      [1, 'shots', 'shots', 'Шотове', 'Shots', null, 'list'],
      [2, 'spirits', 'spirits', 'Спиртни напитки', 'Spirits', { bg: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.', en: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.' }, 'accordion'],
      [3, 'sets', 'sets', 'Комплекти', 'Shot sets', { bg: 'По шест шота, за масата.', en: 'Six shots, for the table.' }, 'accordion']
    ]);
  });

  test('a category\'s row shows its slug, its address on the menu, only while no Section has that slug: the page gives such an id to the Section', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    // the spirits' categories have slugs of their own, whatever their Section's look
    await expect(categoryList({ page, name: 'Спиртни напитки' }).getByRole('listitem').first()).toContainText('· #');
    await expect(categoryList({ page, name: 'Шотове' }).getByRole('listitem')).not.toContainText('#');
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).not.toContainText('#');

    // the Sets get another slug: their category's own slug is its address now, at once
    await sectionRow({ page, name: 'Сетове' }).getByRole('button', { name: 'Промени' }).click();
    const f = sectionForm(page);
    await f.getByLabel('Адрес в менюто').fill('shot-sets');
    await f.getByRole('button', { name: 'Запази раздела' }).click();
    await expect(said({ page, text: 'Разделът е запазен.' })).toBeVisible();
    await expect(sectionRow({ page, name: 'Сетове' })).toContainText('Списък · #shot-sets');
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).toContainText(['2 реда · #sets']);
    await expect(categoryList({ page, name: 'Шотове' }).getByRole('listitem')).not.toContainText('#');
  });

  test('a Section that holds categories, hidden ones too, isn\'t deleted: the panel names them; an empty one is, a starting one too', async ({ page, privateBackend }) => {
    const nuts = await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/sections', body: { ...NUTS, position: 4 } });
    await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/sections', body: { slug: 'juices', name: { bg: 'Сокове', en: 'Juices' }, description: null, look: 'list', position: 5 } });
    for (const [i, [slug, bg, en]] of [['almonds', 'Бадеми', 'Almonds'], ['cashews', 'Кашу', 'Cashews']].entries()) {
      await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/categories', body: oneItemCategory({ slug, bg, en, section: nuts.id, position: i + 1 }) });
    }
    // the cashews all hidden from the site: still in the Section
    const { id: cashewsId, ...cashews } = (await storedCategories(privateBackend)).find(c => c.slug === 'cashews');
    await privateBackend.callAsAdmin({ method: 'PUT', path: `/admin/categories/${cashewsId}`, body: { ...cashews, items: cashews.items.map(item => ({ ...item, hidden: true })) } });
    await openCategories({ page, backend: privateBackend, sections: 5 });
    const ask = page.getByRole('dialog', { name: 'Изтриване' });

    await sectionRow({ page, name: 'Сетове' }).getByRole('button', { name: 'Изтрий' }).click();
    await expect(ask).toContainText('Да изтрия ли раздела „Сетове“?');
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Разделът „Сетове“ не е изтрит: в него е категорията „Сетове“. Премести я в друг раздел или я изтрий и опитай пак.' })).toBeVisible();

    await sectionRow({ page, name: 'Ядки' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Разделът „Ядки“ не е изтрит: в него са категориите „Бадеми“ и „Кашу“. Премести ги в друг раздел или ги изтрий и опитай пак.' })).toBeVisible();
    await expect(listOfSections(page).getByRole('listitem')).toHaveCount(5);

    await sectionRow({ page, name: 'Сокове' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    await expect(said({ page, text: 'Разделът е изтрит.' })).toBeVisible();
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor([...STARTING_ROWS, ['Ядки', 'Nuts']]));
    expect(await offered(page)).toEqual([...STARTING_NAMES, 'Ядки']);
    await expect(listHeadings(page)).toHaveText([...STARTING_NAMES, 'Ядки']);

    // the sets' one category moved to the shots, where it goes last: then the sets go
    await categoryList({ page, name: 'Сетове' }).getByRole('button', { name: 'Промени' }).click();
    await categoryForm(page).getByLabel('Раздел', { exact: true }).selectOption({ label: 'Шотове' });
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Промените са запазени.' })).toBeVisible();
    await expect(categoryList({ page, name: 'Шотове' }).getByRole('listitem')).toHaveText([/^Шотове/, /^Сетове/]);
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).toHaveCount(0);
    expect((await storedCategories(privateBackend)).find(c => c.slug === 'sets')).toMatchObject({ section: 'shots', position: 2 });
    await sectionRow({ page, name: 'Сетове' }).getByRole('button', { name: 'Изтрий' }).click();
    await ask.getByRole('button', { name: 'Изтрий' }).click();
    // the same words as the delete before: the list tells this one has gone through
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor([['Шотове', 'Shots'], ['Спиртни напитки', 'Spirits'], ['Ядки', 'Nuts']]));
    await expect(said({ page, text: 'Разделът е изтрит.' })).toBeVisible();
    expect(await offered(page)).toEqual(['Шотове', 'Спиртни напитки', 'Ядки']);
    expect((await storedSections(privateBackend)).map(s => s.slug)).toEqual(['shots', 'spirits', 'nuts']);
  });

  test('a slug that isn\'t one, one the menu page keeps for itself, or another Section\'s is refused next to it, and nothing is added', async ({ page, privateBackend }) => {
    await openCategories({ page, backend: privateBackend });
    const f = sectionForm(page);
    const slug = f.getByLabel('Адрес в менюто');
    await f.getByLabel('Име на български').fill('Коктейли');
    await f.getByLabel('Име на английски').fill('Cocktails');
    await slug.fill('Коктейли');
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(slug).toHaveAccessibleDescription(/Напиши адреса с малки латински букви, цифри и тирета, например nuts\.$/);
    await expect(slug).toBeFocused();

    // the menu page's own: its cocktails' part
    await slug.fill('cocktails');
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(slug).toHaveAccessibleDescription(/Този адрес е запазен за страницата на менюто\. Избери друг\.$/);
    await expect(slug).toBeFocused();

    await slug.fill('spirits');
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(slug).toHaveAccessibleDescription(/Друг раздел вече има този адрес\. Избери друг\.$/);
    await expect(slug).toBeFocused();
    await expect(listOfSections(page).getByRole('listitem')).toHaveCount(3);
    expect(await storedSections(privateBackend)).toHaveLength(3);

    await slug.fill('drinks');
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(said({ page, text: 'Разделът е добавен.' })).toBeVisible();
    await expect(sectionRow({ page, name: 'Коктейли' })).toContainText('Списък · #drinks');
  });

  test('a description over 300 characters, pasted in, is kept whole and told next to its box; nothing is sent', async ({ page, privateBackend }) => {
    let posted = 0;
    await page.route(`${privateBackend.url}/admin/sections`, route => { if (route.request().method() === 'POST') posted++; return route.continue(); });
    await openCategories({ page, backend: privateBackend });
    const f = sectionForm(page);
    const long = 'x'.repeat(301);
    await f.getByLabel('Име на български').fill(NUTS.name.bg);
    await f.getByLabel('Име на английски').fill(NUTS.name.en);
    await f.getByLabel('Описание на български').fill(NUTS.description.bg);
    await f.getByLabel('Описание на английски').fill(long);
    await expect(f.getByLabel('Описание на английски'), 'nothing is cut').toHaveValue(long);
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(f.getByLabel('Описание на английски')).toHaveAccessibleDescription(/Описанието е до 300 знака на всеки език\.$/);
    await expect(f.getByLabel('Описание на английски')).toBeFocused();
    await expect(f.getByLabel('Описание на български')).not.toHaveAttribute('aria-invalid', 'true');
    expect(posted).toBe(0);

    // 300 is enough
    await f.getByLabel('Описание на английски').fill('x'.repeat(300));
    await f.getByRole('button', { name: 'Добави раздел' }).click();
    await expect(said({ page, text: 'Разделът е добавен.' })).toBeVisible();
    expect((await storedSections(privateBackend)).at(-1).description.en).toHaveLength(300);
  });

  test('a description the backend refuses is told next to its box: in one language only, or too long; nothing is added', async ({ page, privateBackend }) => {
    // the panel sends both languages; on the way the description becomes one the backend refuses, and its answer comes back as it is
    let description = null;
    await page.route(`${privateBackend.url}/admin/sections`, route => (route.request().method() === 'POST'
      ? route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), description }) })
      : route.continue()));
    await openCategories({ page, backend: privateBackend });
    const f = sectionForm(page);
    await f.getByLabel('Име на български').fill(NUTS.name.bg);
    await f.getByLabel('Име на английски').fill(NUTS.name.en);
    await f.getByLabel('Описание на български').fill(NUTS.description.bg);
    await f.getByLabel('Описание на английски').fill(NUTS.description.en);
    for (const [sent, box, message] of [
      [{ bg: ' ', en: NUTS.description.en }, 'Описание на български', 'Напиши описанието и на български, или изтрий и двете.'],
      [{ bg: NUTS.description.bg, en: '' }, 'Описание на английски', 'Напиши описанието и на английски, или изтрий и двете.'],
      [{ bg: NUTS.description.bg, en: 'x'.repeat(301) }, 'Описание на български', 'Описанието е до 300 знака на всеки език.']
    ]) {
      description = sent;
      await f.getByRole('button', { name: 'Добави раздел' }).click();
      await expect(f.getByLabel(box)).toHaveAccessibleDescription(new RegExp(`${H.escapeRegExp(message)}$`));
      await expect(f.getByLabel(box)).toBeFocused();
    }
    expect(await storedSections(privateBackend)).toHaveLength(3);
  });

  test('a category whose Section is gone is listed last, under «Без раздел»: the Admin opens it and moves it to a Section', async ({ page, privateBackend }) => {
    // the sets' category is read as in a Section that is gone (saved into it at the instant it was deleted), until it moves
    await page.route(`${privateBackend.url}/admin/categories`, async route => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const json = (await response.json()).map(c => (c.section === 'sets' ? { ...c, section: 'gone' } : c));
      return route.fulfill({ response, json });
    });
    await openCategories({ page, backend: privateBackend });
    await expect(listHeadings(page)).toHaveText([...STARTING_NAMES, 'Без раздел']);
    const orphans = categoryList({ page, name: 'Без раздел' });
    await expect(orphans.getByRole('listitem')).toHaveText([/^Сетове\s*Sets\s*2 реда/]);
    await expect(categoryList({ page, name: 'Сетове' }).getByRole('listitem')).toHaveCount(0);
    // it has no place to move to till it is in a Section
    await expect(orphans.getByRole('button', { name: /^По-на/ })).toHaveCount(2);
    for (const arrow of await orphans.getByRole('button', { name: /^По-на/ }).all()) await expect(arrow).toBeDisabled();

    // a save asks for a Section, as the backend does
    await orphans.getByRole('button', { name: 'Промени' }).click();
    const sectionBox = categoryForm(page).getByLabel('Раздел', { exact: true });
    await expect(sectionBox).toHaveValue('');
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(sectionBox).toHaveAccessibleDescription(/Избери раздел\.$/);
    await expect(sectionBox).toBeFocused();
    await sectionBox.selectOption({ label: 'Шотове' });
    await categoryForm(page).getByRole('button', { name: 'Запази промените' }).click();
    await expect(said({ page, text: 'Промените са запазени.' })).toBeVisible();
    await expect(categoryList({ page, name: 'Шотове' }).getByRole('listitem')).toHaveText([/^Шотове/, /^Сетове/]);
    // none is left without one: the heading goes
    await expect(listHeadings(page)).toHaveText(STARTING_NAMES);
    expect((await storedCategories(privateBackend)).find(c => c.slug === 'sets')).toMatchObject({ section: 'shots', position: 2 });
  });

  test('a category saved into a Section deleted meanwhile asks for another, and «Раздел» no longer offers that one', async ({ page, privateBackend }) => {
    const nuts = await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/sections', body: { ...NUTS, position: 4 } });
    await openCategories({ page, backend: privateBackend, sections: 4 });
    // another phone deletes it
    await privateBackend.callAsAdmin({ method: 'DELETE', path: `/admin/sections/${nuts.id}` });

    const own = categoryForm(page).getByRole('group', { name: 'Категорията' });
    const sectionBox = own.getByLabel('Раздел', { exact: true });
    await sectionBox.selectOption({ label: 'Ядки' });
    await own.getByLabel('Име на български').fill('Бадеми');
    await own.getByLabel('Име на английски').fill('Almonds');
    await categoryForm(page).getByRole('button', { name: 'Добави ред' }).click();
    const item = categoryForm(page).getByRole('group', { name: '1. нов ред' });
    await item.getByLabel('Име на английски').fill('Almonds 100 g');
    await item.getByLabel('Цена, €').fill('4');
    await item.getByLabel('Име на български').fill('Бадеми 100 g');
    await categoryForm(page).getByRole('button', { name: 'Добави категория' }).click();
    await expect(sectionBox).toHaveAccessibleDescription(/Избери раздел\.$/);
    await expect(sectionBox).toBeFocused();
    // the Sections are loaded again: it is gone from «Раздел» and the list, and none is chosen
    await expect.poll(() => offered(page)).toEqual(STARTING_NAMES);
    await expect(sectionBox).toHaveValue('');
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    expect((await storedCategories(privateBackend)).map(c => c.slug)).not.toContain('almonds');
  });

  test('the Special night\'s category picker groups the categories under their Sections\' current names, in their order', async ({ page, privateBackend }) => {
    const nuts = await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/sections', body: { ...NUTS, position: 4 } });
    await privateBackend.callAsAdmin({ method: 'POST', path: '/admin/categories', body: oneItemCategory({ slug: 'almonds', bg: 'Бадеми', en: 'Almonds', section: nuts.id }) });
    await privateBackend.addSpecialNight({ title: { bg: 'Хелоуин', en: 'Halloween' } });
    await openCategories({ page, backend: privateBackend, sections: 4 });
    // the spirits renamed, and the nuts one place up, before them
    await sectionRow({ page, name: 'Спиртни напитки' }).getByRole('button', { name: 'Промени' }).click();
    await sectionForm(page).getByLabel('Име на български').fill('Напитки');
    await sectionForm(page).getByRole('button', { name: 'Запази раздела' }).click();
    await expect(said({ page, text: 'Разделът е запазен.' })).toBeVisible();
    await expect(sectionRow({ page, name: 'Напитки' })).toBeVisible();
    await sectionRow({ page, name: 'Ядки' }).getByRole('button', { name: 'По-нагоре: „Ядки“' }).click();
    await expect(said({ page, text: 'Подредбата на разделите е запазена.' })).toBeVisible();

    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Специални вечери' }).click();
    await expect(H.nightsSection(page).locator('[aria-busy="true"]')).toHaveCount(0);
    await H.nightRow({ page, title: 'Хелоуин' }).getByRole('button', { name: 'Промени' }).click();
    const nightForm = H.nightsSection(page).getByRole('form', { name: /специална вечер/ });
    const picker = nightForm.getByLabel('Категория от менюто', { exact: true });
    await expect.poll(() => picker.locator('optgroup').evaluateAll(groups => groups.map(g => g.label))).toEqual(['Шотове', 'Сетове', 'Ядки', 'Напитки']);
    await expect(picker.locator('optgroup[label="Ядки"] option')).toHaveText(['Бадеми']);
    await expect(picker.locator('optgroup[label="Напитки"] option')).toHaveCount(10);
    // a pick says which Section it is from
    await picker.selectOption({ label: 'Бадеми' });
    await nightForm.getByRole('button', { name: 'Добави категорията' }).click();
    await expect(nightForm.getByRole('list', { name: 'Категории', exact: true }).getByRole('listitem')).toHaveText([/^Бадеми Ядки/]);
  });

  test('when the Sections can\'t be had, the panel says so, and «Опитай пак» loads them, «Раздел» and the lists with them', async ({ page, privateBackend }) => {
    // the first read of the Sections fails; the next goes through
    let failures = 1;
    await page.route(`${privateBackend.url}/admin/sections`, route => (route.request().method() === 'GET' && failures-- > 0
      ? route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' } })
      : route.continue()));
    await H.openPage(page, '/admin/', { backend: privateBackend.url });
    await H.signIn({ page, password: privateBackend.password });
    await page.getByRole('navigation', { name: 'Раздели' }).getByRole('link', { name: 'Категории' }).click();
    await expect(section(page).getByRole('alert').filter({ hasText: 'Разделите' })).toHaveText('Разделите не се заредиха: сървърът отказа. Опитай пак след малко.');
    expect(await offered(page)).toEqual([]);

    await section(page).getByRole('button', { name: 'Опитай пак' }).click();
    await expect(listOfSections(page).getByRole('listitem')).toHaveText(rowsFor(STARTING_ROWS));
    expect(await offered(page)).toEqual(STARTING_NAMES);
    await expect(categoryList({ page, name: 'Спиртни напитки' }).getByRole('listitem')).toHaveCount(10);
    await expect(section(page).getByRole('button', { name: 'Опитай пак' })).toBeHidden();
  });
});
