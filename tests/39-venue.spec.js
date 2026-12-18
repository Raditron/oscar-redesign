// #39 The venue settings on the site and in the admin panel: the opening hours, the open-now lines and every contact
// come from the backend (GET /public/venue-settings), on the four pages, in both languages (the happy hour has come from
// its own read, GET /public/happy-hour, since #65; its tests are tests/66-happy-hour-site.spec.js's, the two here only
// set it the way the admin does, PUT /admin/happy-hour). A test that
// changes them does so on a backend of its own (the privateBackend fixture, tests/backend.js), through the admin API
// or the panel, as the bar's staff would.
const { test, expect, closedBackendUrl } = require('./backend');
const H = require('./helpers');

/** Changes the venue settings `backend` holds: change(venue) edits what it has in place, and it is saved, as the admin API takes it. */
async function changeVenue({ backend, change }) {
  const venue = await backend.callAsAdmin({ path: '/admin/venue-settings' });
  change(venue);
  return backend.callAsAdmin({ method: 'PUT', path: '/admin/venue-settings', body: venue });
}

/** Changes the happy hour `backend` holds (#65): change(happyHour) edits what it has in place, and it is saved whole, as the admin API takes it. */
async function changeHappyHour({ backend, change }) {
  const happyHour = await backend.callAsAdmin({ path: '/admin/happy-hour' });
  change(happyHour);
  return backend.callAsAdmin({ method: 'PUT', path: '/admin/happy-hour', body: happyHour });
}

const SLOGAN = 'allow yourself to be yourself.';
const textOf = loc => loc.evaluate(el => el.textContent.replace(/\s+/g, ' ').trim());
/** The happy-hour blocks of a page, by where they are: the hero slate and the key under the week, or the menu title. */
const happyBlocks = ({ page, P }) => {
  const starts = region => region.locator('p, li').filter({ hasText: /^\s*−\d+%/ });
  return P.kind === 'home'
    ? { 'hero slate': starts(page.getByRole('region', { name: SLOGAN }).getByRole('list')), 'under the week': starts(page.locator('#visit')) }
    : { 'menu title': starts(page.getByRole('region', { name: P.lang === 'bg' ? 'Меню' : 'Menu', exact: true })) };
};

test.describe('the open-now lines follow the hours the bar keeps', () => {
  test('Saturday closing at 01:00 instead of 03:00', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => { v.weeklySchedule.saturday = { opensAt: '18:00', closesAt: '01:00' }; } });
    for (const [now, said] of [
      ['2026-11-21T23:00', 'Open now until 01:00'],
      ['2026-11-22T00:30', 'Closing soon at 01:00'],
      ['2026-11-22T01:30', 'Closed opens today at 18:00']
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await expect(H.headerStatus(page), now).toHaveText(said);
    }
  });
});

test.describe('the happy hour the bar keeps', () => {
  test('30% off from 19:00 to 21:00: every block says so, and so do the open-now lines while it is on', async ({ page, privateBackend }) => {
    await changeHappyHour({ backend: privateBackend, change: h => {
      for (const day of Object.keys(h.week)) h.week[day] = { from: '19:00', to: '21:00' };
      h.discountPercent = 30;
    } });
    const said = { bg: '−30% отстъпка Happy hour всяка вечер 19:00–21:00', en: '−30% off Happy hour every night 19:00–21:00' };
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-16T22:00' });
      for (const [where, block] of Object.entries(happyBlocks({ page, P }))) {
        await expect(block, `${P.name}: ${where}`).toHaveCount(1);
        expect(await textOf(block), `${P.name}: ${where}`).toBe(said[P.lang]);
      }
    }
    for (const [now, line] of [
      ['2026-11-16T18:30', 'Open now until 23:30'],
      ['2026-11-16T19:00', 'Happy hour −30% off until 21:00'],
      ['2026-11-16T20:59', 'Happy hour −30% off until 21:00'],
      ['2026-11-16T21:00', 'Open now until 23:30']
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await expect(H.headerStatus(page), now).toHaveText(line);
    }
  });
});

/**
 * The week of hours as drawn in the visit section: each row's day and hours, the axis labels, and where things stand
 * on the bar as a share of its width (0–1): the night's fill (from, width), the happy-hour hatch (from, width) and the
 * now-line, when there is one. Rounded to 0.001.
 */
const drawnWeek = page => page.locator('#visit table').evaluate(table => {
  const r = x => Math.round(x * 1000) / 1000;
  const wrap = table.parentElement;
  const axis = [...wrap.querySelectorAll('[aria-hidden="true"] span')].map(s => {
    const box = s.parentElement.getBoundingClientRect(), at = s.getBoundingClientRect();
    // a label stands centred on its hour, the first one starts at it and the last ends at it
    const x = s === s.parentElement.firstElementChild ? at.left : s === s.parentElement.lastElementChild ? at.right : (at.left + at.right) / 2;
    return { text: s.textContent, at: r((x - box.left) / box.width) };
  });
  const rows = [...table.rows].map(tr => {
    const cell = tr.querySelector('td'), bar = cell.firstElementChild, b = bar.getBoundingClientRect();
    const share = el => el && { from: r((el.getBoundingClientRect().left - b.left) / b.width), width: r(el.getBoundingClientRect().width / b.width) };
    const hatch = getComputedStyle(bar, '::after');
    const line = bar.querySelector('em');
    return {
      day: tr.querySelector('th').textContent, hours: cell.textContent.trim(),
      fill: share(bar.querySelector('i')),
      hatch: parseFloat(hatch.width) ? { from: r(parseFloat(hatch.left) / b.width), width: r(parseFloat(hatch.width) / b.width) } : null,
      now: line ? r((line.getBoundingClientRect().left - b.left) / b.width) : null
    };
  });
  // the summary as it is seen: its text, or what its CSS draws in its place (::before) when it has none
  const summary = wrap.nextElementSibling, drawn = getComputedStyle(summary, '::before').content;
  return { axis, rows, summary: summary.textContent || (/^(none|normal)$/.test(drawn) ? '' : drawn.replace(/^"|"$/g, '')) };
});

test.describe('the week of hours is drawn from the hours the bar keeps', () => {
  test('with the seeded hours it is the picture it has always been', async ({ page }) => {
    await H.openPage(page, '/en/index.html', { now: '2026-11-20T18:30' });
    await H.waitUntilFilled(page.locator('#visit'));
    const week = await drawnWeek(page);
    // as the HTML drew it before #39: 18:00 → 03:00 across the bar, every night from 18:00
    expect(week.axis).toEqual([{ text: '18:00', at: 0 }, { text: '21:00', at: 0.333 }, { text: '00:00', at: 0.667 }, { text: '03:00', at: 1 }]);
    const evening = { from: 0, width: 0.611 }, thursday = { from: 0, width: 0.889 }, late = { from: 0, width: 1 };
    const hatch = { from: 0, width: 0.222 };
    expect(week.rows).toEqual([
      { day: 'Monday', hours: '18:00 – 23:30', fill: evening, hatch, now: null },
      { day: 'Tuesday', hours: '18:00 – 23:30', fill: evening, hatch, now: null },
      { day: 'Wednesday', hours: '18:00 – 23:30', fill: evening, hatch, now: null },
      { day: 'Thursday', hours: '18:00 – 02:00', fill: thursday, hatch, now: null },
      // Friday 18:30: tonight, a eighteenth of the way in
      { day: 'Friday', hours: '18:00 – 03:00', fill: late, hatch, now: expect.closeTo(0.056, 2) },
      { day: 'Saturday', hours: '18:00 – 03:00', fill: late, hatch, now: null },
      { day: 'Sunday', hours: '18:00 – 23:30', fill: evening, hatch, now: null }
    ]);
    expect(week.summary).toBe('Thursdays until 02:00. Fridays and Saturdays until 03:00.');
  });

  test('Friday and Saturday until 02:00, happy hour 19:00–20:00: the axis ends at 02:00 and everything moves with it', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => {
      v.weeklySchedule.friday = v.weeklySchedule.saturday = { opensAt: '18:00', closesAt: '02:00' };
    } });
    await changeHappyHour({ backend: privateBackend, change: h => {
      for (const day of Object.keys(h.week)) h.week[day] = { from: '19:00', to: '20:00' };
    } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-20T23:00' });
    await H.waitUntilFilled(page.locator('#visit'));
    const week = await drawnWeek(page);
    // eight hours across the bar now
    expect(week.axis).toEqual([{ text: '18:00', at: 0 }, { text: '21:00', at: 0.375 }, { text: '00:00', at: 0.75 }, { text: '02:00', at: 1 }]);
    const hatch = { from: 0.125, width: 0.125 };
    expect(week.rows[0]).toEqual({ day: 'Monday', hours: '18:00 – 23:30', fill: { from: 0, width: expect.closeTo(0.6875, 2) }, hatch, now: null });
    expect(week.rows[4]).toEqual({ day: 'Friday', hours: '18:00 – 02:00', fill: { from: 0, width: 1 }, hatch, now: expect.closeTo(0.625, 2) });
    expect(week.rows[5].hours).toBe('18:00 – 02:00');
    expect(week.summary).toBe('Thursdays, Fridays and Saturdays until 02:00.');
  });

  test('closed all week: every row reads closed, and the bars keep their hour lines', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => { Object.keys(v.weeklySchedule).forEach(d => { v.weeklySchedule[d] = null; }); } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-20T22:00' });
    await H.waitUntilFilled(page.locator('#visit'));
    const week = await drawnWeek(page);
    expect(week.rows.map(r => r.hours)).toEqual(Array(7).fill('Closed'));
    expect(week.summary, 'the late nights under the week').toBe('');
    const lines = await page.locator('#visit .v2-bar').evaluateAll(bars => bars.map(b => getComputedStyle(b).backgroundImage));
    expect(lines, 'the bars\' hour lines').toEqual(Array(7).fill(expect.stringMatching(/^repeating-linear-gradient/)));
    await expect(H.headerStatus(page)).toHaveText('Closed');
  });

  test('no night past midnight: nothing is written under the week', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => { Object.keys(v.weeklySchedule).forEach(d => { v.weeklySchedule[d] = { opensAt: '18:00', closesAt: '23:30' }; }); } });
    for (const lang of ['bg', 'en']) {
      await H.openPage(page, H.page(lang, 'home').path, { backend: privateBackend.url, now: '2026-11-20T22:00' });
      await H.waitUntilFilled(page.locator('#visit'));
      const week = await drawnWeek(page);
      expect(week.rows.map(r => r.hours), lang).toEqual(Array(7).fill('18:00 – 23:30'));
      expect(week.summary, `${lang}: the late nights under the week`).toBe('');
    }
  });
});

/** Which row of the week is marked as tonight, and what it reads. */
const tonight = page => page.locator('#visit tr[aria-current="date"]').evaluateAll(trs => trs.map(tr => tr.textContent.trim()));

// The backend's own ServiceNight cases on weeks other than the bar's (backend/tests/support/service-night-cases.ts,
// which backend/tests/domain/service-night.test.ts runs too): the site's copy of the rule marks the same nights
const { SERVICE_NIGHT_CASES_ON_CLOSED_DAYS, SERVICE_NIGHT_CASES_CLOSING_AT_MIDNIGHT } = require('../backend/tests/support/service-night-cases.ts');
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The weekday of a 'YYYY-MM-DD' date, in English (read in UTC, so the browser's time zone plays no part). */
const weekdayOf = date => DAYS_EN[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** At each case's moment the week marks its ServiceNight's weekday as tonight (the English home page on `backend`). */
async function expectNightsMarked({ page, backend, cases }) {
  for (const { when, sofiaTime, serviceNight } of cases) {
    await H.openPage(page, '/en/index.html', { backend: backend.url, now: sofiaTime });
    await H.waitUntilFilled(page.locator('#visit'));
    expect(await page.locator('#visit tr[aria-current="date"] th').allTextContents(), when).toEqual([weekdayOf(serviceNight)]);
  }
}

test.describe('a weekday marked closed', () => {
  // Monday and Saturday closed, as in the backend's own cases
  test('shows as closed in the week and in the open-now lines, and its night is its own', async ({ page, privateBackend }) => {
    const { changes, cases } = SERVICE_NIGHT_CASES_ON_CLOSED_DAYS;
    await changeVenue({ backend: privateBackend, change: v => { Object.assign(v.weeklySchedule, changes); } });
    await expectNightsMarked({ page, backend: privateBackend, cases });
    for (const [lang, week, monday, summary] of [
      ['bg', 'Понеделник', 'ПонеделникЗатворено', 'Четвъртък до 02:00. Петък до 03:00.'],
      ['en', 'Monday', 'MondayClosed', 'Thursdays until 02:00. Fridays until 03:00.']
    ]) {
      await H.openPage(page, H.page(lang, 'home').path, { backend: privateBackend.url, now: '2026-11-23T20:00' });
      // the week and the open-now lines are drawn as the hours land, with the visit section
      await H.waitUntilFilled(page.locator('#visit'));
      const rows = page.getByRole('table', { name: lang === 'bg' ? 'Работно време' : 'Opening hours' }).getByRole('row');
      await expect(rows.filter({ hasText: week })).toHaveText(monday);
      await expect(rows.filter({ hasText: lang === 'bg' ? 'Събота' : 'Saturday' })).toHaveText(lang === 'bg' ? 'СъботаЗатворено' : 'SaturdayClosed');
      // a closed night has no hours drawn, and no now-line
      expect(await rows.first().locator('i, em').count()).toBe(0);
      // Monday 20:00, closed: Monday's night all the same
      expect(await tonight(page)).toEqual([monday]);
      await expect(H.headerStatus(page)).toHaveText(lang === 'bg' ? 'Затворено отваря утре в 18:00' : 'Closed opens tomorrow at 18:00');
      await expect(page.locator('#visit .v2-week-wrap + p')).toHaveText(summary);
    }
    for (const [now, night, status] of [
      // Friday's night still runs into a closed Saturday
      ['2026-11-21T01:30', 'Friday18:00 – 03:00', 'Open now until 03:00'],
      ['2026-11-21T20:00', 'SaturdayClosed', 'Closed opens tomorrow at 18:00'],
      // nothing carries past midnight from a closed Saturday: Sunday 01:30 is Sunday's
      ['2026-11-22T01:30', 'Sunday18:00 – 23:30', 'Closed opens today at 18:00'],
      // after Sunday's close the next night is Tuesday's
      ['2026-11-22T23:45', 'Sunday18:00 – 23:30', 'Closed opens Tuesday at 18:00']
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await H.waitUntilFilled(page.locator('#visit'));
      expect(await tonight(page), now).toEqual([night]);
      await expect(H.headerStatus(page), now).toHaveText(status);
    }
    await H.openPage(page, '/mainmenu/index.html', { backend: privateBackend.url, now: '2026-11-22T23:45' });
    await expect(H.headerStatus(page)).toHaveText('Затворено отваря във вторник в 18:00');
  });
});

test.describe('a night that closes at exactly midnight', () => {
  // Saturday 18:00–00:00, as in the backend's own cases. Its night runs to the last minute before midnight, and no further
  test('keeps 23:59 in its own night, and the next night starts at 00:00', async ({ page, privateBackend }) => {
    const { changes, cases } = SERVICE_NIGHT_CASES_CLOSING_AT_MIDNIGHT;
    await changeVenue({ backend: privateBackend, change: v => { Object.assign(v.weeklySchedule, changes); } });
    await expectNightsMarked({ page, backend: privateBackend, cases });
    for (const [now, night, status] of [
      ['2026-11-21T23:59', 'Saturday18:00 – 00:00', 'Closing soon at 00:00'],
      ['2026-11-22T00:00', 'Sunday18:00 – 23:30', 'Closed opens today at 18:00']
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await H.waitUntilFilled(page.locator('#visit'));
      expect(await tonight(page), now).toEqual([night]);
      await expect(H.headerStatus(page), now).toHaveText(status);
    }
  });
});

// Contacts unlike the bar's, so a value left in the HTML can't pass for one from the backend
const OTHER_CONTACTS = {
  reservationPhone: '+359 888 123 456',
  generalEmail: 'hello@example.com',
  eventsEmail: 'parties@example.com',
  eventsPhone: '+359 877 11 22 33',
  address: { bg: 'бул. „Витоша“ 1, 1463 София', en: '1 Vitosha Blvd, 1463 Sofia' },
  mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=Vitosha+1%2C+Sofia',
  instagramHandle: 'oscar.test',
  facebookUrl: 'https://www.facebook.com/OscarTest'
};
const barOf = async page => (await page.locator('script[type="application/ld+json"]').allTextContents())
  .map(text => JSON.parse(text)).find(b => b['@type'] === 'BarOrPub');

test.describe('the home page\'s structured data (JSON-LD) is built from the venue settings', () => {
  // the block as the HTML carried it before #39, the seeded settings being the same values
  const SEEDED = {
    bg: { street: 'ул. „Славянска“ 15', city: 'София' },
    en: { street: '15 Slavyanska St', city: 'Sofia' }
  };
  for (const lang of ['bg', 'en']) {
    test(`${lang.toUpperCase()}: with the seeded settings it is the block it has always been`, async ({ page }) => {
      await H.openPage(page, H.page(lang, 'home').path);
      await H.waitUntilFilled(page);
      const site = H.page(lang, 'home').url;
      expect(await barOf(page)).toEqual({
        '@context': 'https://schema.org',
        '@type': 'BarOrPub',
        '@id': `${site}#bar`,
        name: lang === 'bg' ? 'Оскар клуб' : 'Oscar Club',
        alternateName: lang === 'bg' ? 'Oscar Club' : 'Оскар клуб',
        url: site,
        image: ['https://oscarclubsofia.com/assets/img/storefront.webp', 'https://oscarclubsofia.com/assets/share/oscar-club.jpg'],
        logo: 'https://oscarclubsofia.com/assets/icons/icon-512.png',
        telephone: '+359899666633',
        address: { '@type': 'PostalAddress', streetAddress: SEEDED[lang].street, addressLocality: SEEDED[lang].city, postalCode: '1000', addressCountry: 'BG' },
        geo: { '@type': 'GeoCoordinates', latitude: 42.69269, longitude: 23.32994 },
        hasMap: 'https://maps.google.com/?cid=15436931361011065073',
        openingHoursSpecification: [
          { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday'], opens: '18:00', closes: '23:30' },
          { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Thursday', opens: '18:00', closes: '02:00' },
          { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Friday', 'Saturday'], opens: '18:00', closes: '03:00' },
          { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '18:00', closes: '23:30' }
        ],
        hasMenu: H.page(lang, 'menu').url,
        acceptsReservations: true,
        sameAs: ['https://www.instagram.com/oscarclub_official/', 'https://www.facebook.com/OscarClub.sf']
      });
    });
  }

  test('other hours and contacts: the phone, the address, the hours and the profiles follow; a closed day is left out', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => {
      v.contacts = OTHER_CONTACTS;
      v.weeklySchedule.monday = null;
      v.weeklySchedule.saturday = { opensAt: '18:00', closesAt: '01:00' };
    } });
    for (const [lang, street, city] of [['bg', 'бул. „Витоша“ 1', 'София'], ['en', '1 Vitosha Blvd', 'Sofia']]) {
      await H.openPage(page, H.page(lang, 'home').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const bar = await barOf(page);
      expect(bar.telephone).toBe('+359888123456');
      expect(bar.address).toEqual({ '@type': 'PostalAddress', streetAddress: street, addressLocality: city, postalCode: '1463', addressCountry: 'BG' });
      expect(bar.openingHoursSpecification).toEqual([
        { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Tuesday', 'Wednesday'], opens: '18:00', closes: '23:30' },
        { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Thursday', opens: '18:00', closes: '02:00' },
        { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Friday', opens: '18:00', closes: '03:00' },
        { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Saturday', opens: '18:00', closes: '01:00' },
        { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '18:00', closes: '23:30' }
      ]);
      expect(bar.sameAs).toEqual(['https://www.instagram.com/oscar.test/', 'https://www.facebook.com/OscarTest']);
      // not in the venue settings: fixed
      expect(bar.geo).toEqual({ '@type': 'GeoCoordinates', latitude: 42.69269, longitude: 23.32994 });
      expect(bar.hasMap).toBe('https://maps.google.com/?cid=15436931361011065073');
    }
  });
});

test.describe('every contact on the page is the one the bar keeps', () => {
  const TEL = 'tel:+359888123456';
  /** A link's text (spaces made single) and where it goes. */
  const link = loc => loc.evaluate(a => ({ text: a.textContent.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') }));

  for (const lang of ['bg', 'en']) {
    test(`${lang.toUpperCase()} home: header, hero, music, events, visit, footer and thumb bar`, async ({ page, privateBackend }) => {
      await changeVenue({ backend: privateBackend, change: v => { v.contacts = OTHER_CONTACTS; } });
      await page.setViewportSize(H.VIEWPORTS.phone);
      await H.openPage(page, H.page(lang, 'home').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      const bg = lang === 'bg';
      const hero = page.getByRole('region', { name: SLOGAN });

      expect(await link(page.getByRole('banner').locator('a[href^="tel:"]'))).toEqual({ text: '+359 888 123 456', href: TEL });
      await expect(hero.getByRole('link', { name: bg ? 'Обади се за маса' : 'Call to book a table' })).toHaveAttribute('href', TEL);
      expect(await link(hero.getByRole('link', { name: '+359 888 123 456' }))).toEqual({ text: '+359 888 123 456', href: TEL });
      await expect(hero.getByRole('link', { name: bg ? 'или пиши в Instagram' : 'or message us on Instagram' })).toHaveAttribute('href', 'https://ig.me/m/oscar.test');
      const slateAddress = hero.getByRole('listitem').nth(2);
      expect(await textOf(slateAddress)).toBe(bg ? 'бул. „Витоша“ 1 Маршрут↗' : '1 Vitosha Blvd Directions↗');
      await expect(slateAddress.getByRole('link')).toHaveAttribute('href', OTHER_CONTACTS.mapsUrl);

      expect(await link(page.locator('#music').getByRole('link', { name: /@/ }))).toEqual({ text: '@oscar.test↗', href: 'https://www.instagram.com/oscar.test/' });

      const events = page.locator('#events');
      expect(await link(events.getByRole('link', { name: 'parties@example.com' }))).toEqual({ text: 'parties@example.com', href: 'mailto:parties@example.com' });
      expect(await link(events.getByRole('link', { name: '+359 877 11 22 33' }))).toEqual({ text: '+359 877 11 22 33', href: 'tel:+359877112233' });
      expect(await events.getByRole('button').evaluateAll(bs => bs.map(b => b.dataset.copy))).toEqual(['parties@example.com', '+359 877 11 22 33']);

      const visit = page.getByRole('region', { name: bg ? 'Витоша 1' : 'Vitosha 1' });
      await expect(visit.getByRole('heading', { level: 2 })).toHaveAccessibleName(bg ? 'Витоша 1' : 'Vitosha 1');
      await expect(visit.getByRole('heading', { level: 2 }).getByRole('link')).toHaveAttribute('href', OTHER_CONTACTS.mapsUrl);
      expect(await link(visit.getByRole('link', { name: '+359 888 123 456' }))).toEqual({ text: '+359 888 123 456', href: TEL });
      expect(await link(visit.getByRole('link', { name: 'hello@example.com' }))).toEqual({ text: 'hello@example.com', href: 'mailto:hello@example.com' });
      expect(await link(visit.getByRole('link', { name: '@oscar.test' }))).toEqual({ text: '@oscar.test', href: 'https://www.instagram.com/oscar.test/' });
      expect(await link(visit.getByRole('link', { name: 'OscarTest', exact: true }))).toEqual({ text: 'OscarTest', href: 'https://www.facebook.com/OscarTest' });
      await expect(visit.getByRole('link', { name: bg ? 'Маршрут' : 'Directions' })).toHaveAttribute('href', OTHER_CONTACTS.mapsUrl);

      const footer = page.getByRole('contentinfo');
      await expect(footer.getByText(bg ? 'бул. „Витоша“ 1, 1463 София' : '1 Vitosha Blvd, 1463 Sofia', { exact: true })).toBeVisible();
      expect(await link(footer.locator('a[href^="tel:"]'))).toEqual({ text: '+359 888 123 456', href: TEL });
      await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/oscar.test/');
      await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/OscarTest');

      const thumbs = page.getByRole('navigation', { name: H.CHROME[lang].quick }).getByRole('link');
      await expect(thumbs.nth(0)).toHaveAttribute('href', TEL);
      await expect(thumbs.nth(1)).toHaveAttribute('href', OTHER_CONTACTS.mapsUrl);
    });
  }

  test('a Facebook link that names no page (profile.php?id=…) reads "Facebook"', async ({ page, privateBackend }) => {
    const profile = 'https://www.facebook.com/profile.php?id=100064';
    await changeVenue({ backend: privateBackend, change: v => { v.contacts.facebookUrl = profile; } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    expect(await link(page.locator('#visit').getByRole('link', { name: 'Facebook', exact: true }))).toEqual({ text: 'Facebook', href: profile });
  });

  test('the menu pages: header and footer', async ({ page, privateBackend }) => {
    await changeVenue({ backend: privateBackend, change: v => { v.contacts = OTHER_CONTACTS; } });
    for (const lang of ['bg', 'en']) {
      await H.openPage(page, H.page(lang, 'menu').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      expect(await link(page.getByRole('banner').locator('a[href^="tel:"]'))).toEqual({ text: '+359 888 123 456', href: TEL });
      const footer = page.getByRole('contentinfo');
      await expect(footer.getByText(lang === 'bg' ? 'бул. „Витоша“ 1, 1463 София' : '1 Vitosha Blvd, 1463 Sofia', { exact: true })).toBeVisible();
      expect(await link(footer.locator('a[href^="tel:"]'))).toEqual({ text: '+359 888 123 456', href: TEL });
      await expect(footer.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/oscar.test/');
      await expect(footer.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/OscarTest');
    }
  });
});

test('the line-up can\'t be had but the venue settings can: the music section still gives its Instagram line', async ({ page }) => {
  await page.route('**/public/events', route => route.fulfill({
    status: 500,
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' }
  }));
  await H.openPage(page, '/index.html');
  const music = page.locator('#music');
  await H.waitUntilFilled(music, { state: 'unavailable' });
  await expect(music.getByText('Програмата не е достъпна в момента. Маса запазваш на +359 899 666 633.')).toBeVisible();
  const instagram = music.getByRole('link', { name: /@oscarclub_official/ });
  await expect(instagram).toBeVisible();
  await expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/oscarclub_official/');
});

/* ---------- nothing moves as the venue settings land ---------- */
// The parts of a page that show the venue settings, or stand around what does
const STEADY_PARTS = '.v2-hdr, .v2-hero, #music, #events, #visit, .v2-ftr, .v2-abar, .menu-head';

/**
 * Note where everything that can be seen in those parts stands on the page (from its top, so the scroll makes no
 * difference): each part's box, and where each thing in it that shows text or a picture starts. A spot still empty is
 * hidden, with what is in it, and an open-now line still to come shows nothing: neither has anything on it to move.
 */
const noteWhereThingsStand = page => page.evaluate(parts => {
  const boxOf = el => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
  const showsSomething = el => el.textContent.trim() !== '' || el.matches('img, svg, svg *') || !!el.querySelector('img, svg');
  window.__stood = [];
  for (const part of document.querySelectorAll(parts)) {
    for (const el of [part, ...part.querySelectorAll('*')]) {
      const box = boxOf(el);
      if (getComputedStyle(el).visibility === 'visible' && box.w && box.h && showsSomething(el)) window.__stood.push({ el, box, whole: el === part });
    }
  }
  return window.__stood.length;
}, STEADY_PARTS);

/** What has moved since it was noted (or, for a part, changed size): "tag.class: where it was → where it is". */
const whatMoved = page => page.evaluate(() => window.__stood.flatMap(({ el, box, whole }) => {
  const r = el.getBoundingClientRect(), now = { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  const moved = (whole ? ['x', 'y', 'w', 'h'] : ['x', 'y']).some(k => Math.abs(now[k] - box[k]) > 1);
  const round = b => Object.values(b).map(Math.round).join(',');
  return el.isConnected && moved ? [`${el.tagName.toLowerCase()}${[...el.classList].map(c => `.${c}`).join('')}: ${round(box)} → ${round(now)}`] : [];
}));

test.describe('nothing on the page moves as the venue settings land', () => {
  for (const P of H.PAGES) {
    for (const vp of ['phone', 'tablet', 'desktop']) {
      test(`${P.name} (${vp}): the venue settings held back until the page has settled`, async ({ page }) => {
        await page.setViewportSize(H.VIEWPORTS[vp]);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        let release;
        const held = new Promise(go => { release = go; });
        await page.route('**/public/venue-settings', async route => { await held; await route.continue(); });
        await H.openPage(page, P.path, { now: '2026-11-20T22:00' });
        // the fonts, the images and every other part of the page in, the venue settings still on their way
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);
        // (the gig list, the menu's categories and the cocktails, #40 and #41, have landed too: only the venue's wait)
        await expect(page.locator('[aria-busy="true"]:not([data-oc-venue])')).toHaveCount(0);
        await expect(page.locator('[data-oc-venue][aria-busy="true"]').first()).toBeAttached();
        if (P.kind === 'home') {
          // the hero's fixed lines, the ratings and the award, are there all the while
          const slate = page.getByRole('region', { name: SLOGAN }).getByRole('list');
          await expect(slate.getByText(P.lang === 'bg' ? 'Бранд на годината 2024' : 'Brand of the Year 2024')).toBeVisible();
          await expect(slate.getByText('Tripadvisor')).toBeVisible();
        }
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect(await noteWhereThingsStand(page), 'things noted').toBeGreaterThan(0);
        release();
        await H.waitUntilFilled(page);
        expect(await whatMoved(page)).toEqual([]);
      });
    }
  }
});

// The "unavailable" note each part shows when the venue settings can't be had, and without JavaScript: the one place the
// HTML keeps a value, the reservation phone, so a guest can always reach the bar
const UNAVAILABLE = {
  bg: { venue: 'Работното време и контактите не са достъпни в момента. Маса запазваш на +359 899 666 633.',
        events: 'Контактите за събития не са достъпни в момента. Обади ни се на +359 899 666 633.' },
  en: { venue: 'Opening hours and contacts aren’t available right now. Book a table on +359 899 666 633.',
        events: 'The events contacts aren’t available right now. Call us on +359 899 666 633.' }
};

/** What in `part` is hidden yet keeps its room on the page: "tag.class (its height)". */
const roomKeptEmpty = part => part.evaluate(root => [...root.querySelectorAll('*')]
  .filter(el => getComputedStyle(el).visibility === 'hidden' && getComputedStyle(el.parentElement).visibility === 'visible' && el.getBoundingClientRect().height > 0)
  .map(el => `${el.tagName.toLowerCase()}.${el.className} (${Math.round(el.getBoundingClientRect().height)}px)`));

/**
 * The page shows no venue value, only the notes: each named part says the details aren't available and gives the
 * reservation phone as a link that calls it; nothing else links to a phone, an email, a map or a profile; the open-now
 * line, the week and the happy hour aren't there. The visit section, whose heading is the address, is headed "Visit"
 * instead, and keeps no empty room for what it can't show.
 */
async function expectVenueUnavailable({ page, P }) {
  if (P.kind === 'home') {
    const title = P.lang === 'bg' ? 'Посещение' : 'Visit';
    const visit = page.getByRole('region', { name: title, exact: true });
    await expect(visit.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
    expect(await roomKeptEmpty(visit), 'empty room in the visit section').toEqual([]);
  }
  const t = UNAVAILABLE[P.lang];
  const notes = P.kind === 'home'
    ? [[page.getByRole('region', { name: SLOGAN }), t.venue], [page.locator('#events'), t.events], [page.locator('#visit'), t.venue]]
    : [[page.getByRole('region', { name: P.lang === 'bg' ? 'Меню' : 'Menu', exact: true }), t.venue]];
  for (const [part, said] of notes) {
    await expect(part.getByText(said)).toBeVisible();
    await expect(part.getByText(said).getByRole('link', { name: '+359 899 666 633' })).toHaveAttribute('href', 'tel:+359899666633');
  }
  // the only way to call, write or find the bar on the page is the notes' phone (the other parts' notes have it too:
  // on the home page the line-up's, #34, and the cocktails', #41; on the menu the cocktails', #41, and the one of the
  // menu's Sections, #63)
  const othersNotes = 2;
  const reachable = await page.locator('a[href^="tel:"], a[href^="mailto:"], a[href*="instagram.com"], a[href*="ig.me"], a[href*="facebook.com"], a[href*="maps"]')
    .evaluateAll(as => as.filter(a => a.getClientRects().length && getComputedStyle(a).visibility === 'visible').map(a => a.getAttribute('href')));
  expect(reachable, 'links to the bar outside the notes').toEqual(Array(notes.length + othersNotes).fill('tel:+359899666633'));
  await expect(H.headerStatus(page)).toHaveText('');
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText(/−\d+%/)).toHaveCount(0);
  await expect(page.getByText(/\d\d:\d\d/)).toHaveCount(0);
}

test.describe('when the venue settings can\'t be had', () => {
  for (const P of H.PAGES) {
    test(`${P.name}: the backend is down: each part says so and gives the reservation phone, and nothing else is shown`, async ({ page }) => {
      await H.openPage(page, P.path, { backend: await closedBackendUrl() });
      await H.waitUntilFilled(page, { state: 'unavailable' });
      await expectVenueUnavailable({ page, P });
      if (P.kind === 'home') {
        // the ratings and the award are the design's: they stay
        await expect(page.getByRole('region', { name: SLOGAN }).getByText(P.lang === 'bg' ? 'Бранд на годината 2024' : 'Brand of the Year 2024')).toBeVisible();
      }
      await H.expectNoSeriousA11yViolations(page);
    });
  }

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    for (const P of H.PAGES) {
      test(`${P.name}: the same notes, with the reservation phone`, async ({ page }) => {
        await H.openPage(page, P.path);
        await expectVenueUnavailable({ page, P });
        if (P.kind === 'home') {
          await expect(page.getByRole('region', { name: SLOGAN }).getByText(P.lang === 'bg' ? 'Бранд на годината 2024' : 'Brand of the Year 2024')).toBeVisible();
        }
      });
    }
  });
});

test.describe('the HTML keeps no venue value', () => {
  // the bar's hours, happy hour and contacts as the pages carried them before #39, in every form they took
  const VALUES = [
    /\d\d:\d\d/, /\d+ ?%/, /899[\s+]*666[\s+]*633/, /883[\s+]*30[\s+]*50[\s+]*55/, /oscarclub\.sf@gmail\.com/, /events@oscarclubsofia\.com/,
    /oscarclub_official/, /OscarClub\.sf/, /google\.com\/maps/, /Славянска“? 15/, /15 Slavyanska/, /Slavyanska(\+|%2C|,)/, /1000 (София|Sofia)/, /"postalCode"/,
    /"telephone"/, /"openingHoursSpecification"/, /"sameAs"/
  ];
  for (const P of H.PAGES) {
    test(`${P.name}: none, apart from the reservation phone in the "unavailable" notes`, async ({ page }) => {
      const html = await (await page.request.get(P.path)).text();
      // each note: the paragraph that says the content isn't available, with the phone to call. The home page has the
      // venue settings' three (hero, events, visit), the gig list's and the cocktails' (#41); the menu, the venue
      // settings' one and the menu's two (cocktails #41, and one for all the menu's Sections #63), in the menu's own lede
      // voice
      const note = /<p class="(?:v2-)?lede v2-unavail">[^<]*<a class="v2-link tnum" href="tel:\+359899666633">\+359 899 666 633<\/a>\.<\/p>/g;
      expect(html.match(note) || [], 'the notes').toHaveLength(P.kind === 'home' ? 5 : 3);
      const rest = html.replace(note, '');
      for (const value of VALUES) expect(rest.match(value), `${value} in ${P.path}`).toBeNull();
    });
  }
});

test.describe('the descriptions a search engine or a shared link shows', () => {
  for (const P of H.PAGES) {
    test(`${P.name}: no counts, prices or hours in the meta, Open Graph and Twitter descriptions, nor an address in the titles`, async ({ page }) => {
      await H.openPage(page, P.path);
      const head = await page.evaluate(() => Object.fromEntries(['description', 'og:description', 'twitter:description', 'og:title', 'twitter:title']
        .map(k => [k, document.querySelector(`meta[name="${k}"], meta[property="${k}"]`).getAttribute('content')]).concat([['title', document.title]])));
      for (const [k, v] of Object.entries(head)) {
        // the year the bar opened is history, not a number that goes stale
        expect(v.replace('1999', ''), `${k}: "${v}"`).not.toMatch(/\d|€/);
        expect(v, k).not.toMatch(/Славянска|Slavyanska/);
      }
    });
  }
});

/* ---------- the admin panel's Venue section ---------- */
/** The panel's Venue section on `backend`, signed in (again only when the tab's session has ended). */
const openVenueSection = async ({ page, backend }) => {
  await H.openPage(page, '/admin/#venue', { backend: backend.url });
  const section = page.getByRole('region', { name: 'Заведение' });
  await expect(section.or(page.getByRole('form', { name: 'Вход' }))).toBeVisible();
  if (!(await section.isVisible())) await H.signIn({ page, password: backend.password });
  await expect(section).toBeVisible();
  return section;
};
const day = ({ section, name }) => section.getByRole('group', { name });
const saveVenue = section => section.getByRole('button', { name: 'Запази' }).click();
const SAVED = 'Промените са запазени. Сайтът ги показва от следващото отваряне на страница.';
// what the panel says of a happy hour whose times the backend refuses (one that ends before it starts, or after midnight)
const HAPPY_HOUR_TIMES = 'Happy hour започва в 12:00 или по-късно и свършва по-късно същата вечер, преди полунощ.';

test.describe('the admin panel\'s Venue section', () => {
  test('an admin changes Saturday\'s close and the happy hour, and the public hours, status and JSON-LD follow', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    // what the bar keeps now
    await expect(day({ section: section, name: 'Събота' }).getByLabel('Отваря')).toHaveValue('18:00');
    await expect(day({ section: section, name: 'Събота' }).getByLabel('Затваря')).toHaveValue('03:00');
    const happy = section.getByRole('group', { name: 'Happy hour' });
    await expect(happy.getByLabel('От', { exact: true })).toHaveValue('18:00');
    await expect(happy.getByLabel('До')).toHaveValue('20:00');
    await expect(happy.getByLabel('Отстъпка, %')).toHaveValue('50');

    await day({ section: section, name: 'Събота' }).getByLabel('Затваря').fill('01:00');
    await happy.getByLabel('От', { exact: true }).fill('19:00');
    await happy.getByLabel('До').fill('21:00');
    await happy.getByLabel('Отстъпка, %').fill('30');
    await saveVenue(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);

    // Saturday 23:00 and 20:30 on the site
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-21T23:00' });
    await expect(H.headerStatus(page)).toHaveText('Open now until 01:00');
    await H.waitUntilFilled(page);
    const saturday = (await drawnWeek(page)).rows[5];
    expect(saturday).toMatchObject({ day: 'Saturday', hours: '18:00 – 01:00' });
    const hours = (await barOf(page)).openingHoursSpecification;
    expect(hours.slice(2)).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Friday', opens: '18:00', closes: '03:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Saturday', opens: '18:00', closes: '01:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: '18:00', closes: '23:30' }
    ]);
    await H.openPage(page, '/index.html', { backend: privateBackend.url, now: '2026-11-21T20:30' });
    await expect(H.headerStatus(page)).toHaveText('Happy hour −30% отстъпка до 21:00');
    await H.waitUntilFilled(page);
    for (const block of Object.values(happyBlocks({ page, P: H.page('bg', 'home') }))) {
      expect(await textOf(block)).toBe('−30% отстъпка Happy hour всяка вечер 19:00–21:00');
    }
  });

  test('a weekday marked closed shows as closed on the site, and stays marked in the panel', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    const monday = day({ section: section, name: 'Понеделник' });
    const closed = monday.getByRole('checkbox', { name: 'Затворено' });
    // its times stand aside, out of use, and come back if it is unticked before saving
    await closed.check();
    await expect(monday.getByLabel('Отваря')).toBeDisabled();
    await closed.uncheck();
    await expect(monday.getByLabel('Отваря')).toHaveValue('18:00');
    await closed.check();
    await saveVenue(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);

    await H.openPage(page, '/index.html', { backend: privateBackend.url, now: '2026-11-23T20:00' });
    await expect(H.headerStatus(page)).toHaveText('Затворено отваря утре в 18:00');
    await H.waitUntilFilled(page);
    await expect(page.getByRole('table', { name: 'Работно време' }).getByRole('row').first()).toHaveText('ПонеделникЗатворено');

    // back in the panel: still closed, with no times kept for it
    const again = day({ section: await openVenueSection({ page, backend: privateBackend }), name: 'Понеделник' });
    await expect(again.getByRole('checkbox', { name: 'Затворено' })).toBeChecked();
    await expect(again.getByLabel('Отваря')).toBeDisabled();
    await expect(again.getByLabel('Отваря')).toHaveValue('');
  });

  test('the contacts, with the address in Bulgarian and English, are on the site on the next load', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    await expect(section.getByLabel('Телефон за резервации')).toHaveValue('+359 899 666 633');
    await expect(section.getByLabel('Адрес на английски')).toHaveValue('15 Slavyanska St, 1000 Sofia');
    await section.getByLabel('Телефон за резервации').fill('+359 888 123 456');
    await section.getByLabel('Адрес на български').fill('бул. „Витоша“ 1, 1463 София');
    await section.getByLabel('Адрес на английски').fill('1 Vitosha Blvd, 1463 Sofia');
    await section.getByLabel('Instagram').fill('oscar.test');
    await saveVenue(section);
    await expect(section.getByRole('status')).toHaveText(SAVED);

    for (const [lang, heading, address] of [['bg', 'Витоша 1', 'бул. „Витоша“ 1, 1463 София'], ['en', 'Vitosha 1', '1 Vitosha Blvd, 1463 Sofia']]) {
      await H.openPage(page, H.page(lang, 'home').path, { backend: privateBackend.url });
      await H.waitUntilFilled(page);
      await expect(page.getByRole('region', { name: heading }).getByRole('heading', { level: 2 })).toHaveAccessibleName(heading);
      await expect(page.getByRole('contentinfo').getByText(address, { exact: true })).toBeVisible();
      await expect(page.getByRole('banner').getByRole('link', { name: '+359 888 123 456' })).toHaveAttribute('href', 'tel:+359888123456');
      await expect(page.getByRole('region', { name: heading }).getByRole('link', { name: '@oscar.test' })).toHaveAttribute('href', 'https://www.instagram.com/oscar.test/');
    }
  });

  test('what is missing is marked in one go, the first of it gets the focus, and nothing is sent', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    const sent = [];
    page.on('request', req => { if (req.method() === 'PUT') sent.push(req.url()); });
    await day({ section: section, name: 'Събота' }).getByLabel('Затваря').fill('');
    await section.getByRole('group', { name: 'Happy hour' }).getByLabel('Отстъпка, %').fill('150');
    await section.getByLabel('Адрес на български').fill('  ');
    // a closed day's empty times are no matter
    await day({ section: section, name: 'Неделя' }).getByLabel('Отваря').fill('');
    await day({ section: section, name: 'Неделя' }).getByRole('checkbox', { name: 'Затворено' }).check();
    await saveVenue(section);

    await expect(day({ section: section, name: 'Събота' }).getByLabel('Затваря')).toHaveAccessibleDescription('Напиши часа, в който затваря, например 03:00.');
    await expect(day({ section: section, name: 'Събота' }).getByLabel('Затваря')).toBeFocused();
    await expect(section.getByLabel('Отстъпка, %')).toHaveAccessibleDescription('Напиши отстъпката като цяло число от 1 до 100.');
    await expect(section.getByLabel('Адрес на български')).toHaveAccessibleDescription(/^Улица, пощенски код и град, със запетая между тях: ул\. „Славянска“ 15, 1000 София\. Напиши адреса на български/);
    await expect(section.getByLabel('Адрес на български')).toHaveAttribute('aria-invalid', 'true');
    await expect(day({ section: section, name: 'Неделя' }).getByLabel('Отваря')).not.toHaveAttribute('aria-invalid', 'true');
    expect(sent, 'saves sent').toEqual([]);
  });

  test('an address not written "street, postcode city" is marked, as the site couldn\'t cut it, and nothing is sent', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    const sent = [];
    page.on('request', req => { if (req.method() === 'PUT') sent.push(req.url()); });
    await section.getByLabel('Адрес на български').fill('ул. „Славянска“ 15 София');   // no comma, no postcode
    await section.getByLabel('Адрес на английски').fill('15 Slavyanska St, Sofia');     // no postcode
    await saveVenue(section);

    for (const [label, said] of [
      ['Адрес на български', 'Напиши адреса на български: улица, пощенски код и град, например ул. „Славянска“ 15, 1000 София.'],
      ['Адрес на английски', 'Напиши адреса на английски: улица, пощенски код и град, например 15 Slavyanska St, 1000 Sofia.']
    ]) {
      await expect(section.getByLabel(label)).toHaveAttribute('aria-invalid', 'true');
      await expect(section.getByLabel(label)).toHaveAccessibleDescription(new RegExp(`${said.replace(/[.]/g, '\\.')}$`));
    }
    await expect(section.getByLabel('Адрес на български')).toBeFocused();
    expect(sent, 'saves sent').toEqual([]);
  });

  test('what the backend refuses stands next to its field, and nothing is saved', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    await section.getByLabel('Телефон за резервации').fill('0899 666 633');
    await section.getByRole('group', { name: 'Happy hour' }).getByLabel('От', { exact: true }).fill('21:00');
    await day({ section: section, name: 'Неделя' }).getByLabel('Затваря').fill('18:00');
    await saveVenue(section);

    await expect(day({ section: section, name: 'Неделя' }).getByLabel('Отваря')).toHaveAccessibleDescription('Отваря и затваря в един и същи час. Ако денят е почивен, отбележи „Затворено“.');
    await expect(day({ section: section, name: 'Неделя' }).getByLabel('Отваря')).toBeFocused();
    await expect(section.getByRole('group', { name: 'Happy hour' }).getByLabel('От', { exact: true })).toHaveAccessibleDescription(HAPPY_HOUR_TIMES);
    await expect(section.getByLabel('Телефон за резервации')).toHaveAccessibleDescription(/Напиши телефона с кода на държавата, например \+359 899 666 633\.$/);
    // what was typed stays; the bar's details are as they were
    await expect(section.getByLabel('Телефон за резервации')).toHaveValue('0899 666 633');
    expect((await privateBackend.callAsAdmin({ path: '/admin/venue-settings' })).contacts.reservationPhone).toBe('+359 899 666 633');
  });

  test('a happy hour after midnight is refused next to its start, as the site would never show it on, and nothing is saved', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    const happy = section.getByRole('group', { name: 'Happy hour' });
    await happy.getByLabel('От', { exact: true }).fill('00:30');
    await happy.getByLabel('До').fill('02:00');
    await saveVenue(section);

    await expect(happy.getByLabel('От', { exact: true })).toHaveAccessibleDescription(HAPPY_HOUR_TIMES);
    await expect(happy.getByLabel('От', { exact: true })).toBeFocused();
    expect((await privateBackend.callAsAdmin({ path: '/admin/venue-settings' })).happyHour).toEqual({ from: '18:00', to: '20:00', discountPercent: 50 });
  });

  test('with no venue settings saved yet, the form is empty and says to fill it all', async ({ page, privateBackend }) => {
    await page.route(`${privateBackend.url}/admin/venue-settings`, route => (route.request().method() === 'GET'
      ? route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, json: { code: 'VENUE_SETTINGS_NOT_FOUND', message: 'No venue settings have been saved yet.' } })
      : route.continue()));
    const section = await openVenueSection({ page, backend: privateBackend });
    await expect(section.getByRole('status')).toHaveText('Още няма записани данни за заведението: попълни всичко и запази.');
    await expect(day({ section: section, name: 'Понеделник' }).getByLabel('Отваря')).toHaveValue('');
    await expect(section.getByLabel('Телефон за резервации')).toHaveValue('');
    await saveVenue(section);
    await expect(day({ section: section, name: 'Понеделник' }).getByLabel('Отваря')).toBeFocused();
    await expect(section.getByLabel('Линк към Facebook')).toHaveAttribute('aria-invalid', 'true');
  });

  test('signing out leaves nothing of the form on screen', async ({ page, privateBackend }) => {
    const section = await openVenueSection({ page, backend: privateBackend });
    await expect(section.getByLabel('Телефон за резервации')).toHaveValue('+359 899 666 633');
    await page.getByRole('button', { name: 'Изход' }).click();
    await expect(page.getByRole('form', { name: 'Вход' })).toBeVisible();
    await expect(page.locator('#venue-form').getByLabel('Телефон за резервации')).toHaveValue('');
    await expect(page.locator('#venue-form').getByLabel('Отваря').first()).toHaveValue('');
  });

  test('at 375 px nothing runs off the side, and the form passes the axe scan, its messages showing too', async ({ page, privateBackend }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const section = await openVenueSection({ page, backend: privateBackend });
    await expect(section.getByLabel('Телефон за резервации')).toHaveValue('+359 899 666 633');
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'no sideways scroll').toBe(true);
    await H.expectNoSeriousA11yViolations(page);
    await section.getByLabel('Адрес на английски').fill('');
    await day({ section: section, name: 'Петък' }).getByLabel('Отваря').fill('');
    await saveVenue(section);
    await expect(section.getByLabel('Адрес на английски')).toHaveAttribute('aria-invalid', 'true');
    expect(await fits(), 'no sideways scroll with the messages showing').toBe(true);
    for (const box of [day({ section: section, name: 'Петък' }).getByLabel('Затваря'), day({ section: section, name: 'Петък' }).getByRole('checkbox', { name: 'Затворено' }),
      section.getByRole('button', { name: 'Запази' })]) {
      const b = await box.boundingBox();
      expect(b.x + b.width, 'ends on screen').toBeLessThanOrEqual(375);
    }
    await H.expectNoSeriousA11yViolations(page);
  });
});
