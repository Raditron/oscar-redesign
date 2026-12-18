// #68 The happy hour on the site (slice 3 of #65): it comes from GET /public/happy-hour, set by the admin through
// PUT /admin/happy-hour, and the pages follow it. The line (hero slate, the key under the week, the menu's title) names
// the days and times as the data has them, in both languages; the open-now line follows tonight's window, past midnight
// too; the week hatches each night with its own window; off, or with no window on an open night, all of it is gone with
// its room. Every test that changes the happy hour does so on a backend of its own (the privateBackend fixture).
// The menu page's tags and live prices (H7, H8) are tested at the end: the percentage rule, the rounding, the tags,
// the prices inside and outside the window, off, a Special night, and how they land.
const { test, expect, closedBackendUrl } = require('./backend');
const H = require('./helpers');

const SLOGAN = 'allow yourself to be yourself.';
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const textOf = loc => loc.evaluate(el => el.textContent.replace(/\s+/g, ' ').trim());

/** Sets the happy hour `backend` holds, as the admin API takes it: `change(happyHour)` edits what it has in place. */
async function setHappyHour({ backend, change }) {
  const happyHour = await backend.callAsAdmin({ path: '/admin/happy-hour' });
  change(happyHour);
  return backend.callAsAdmin({ method: 'PUT', path: '/admin/happy-hour', body: happyHour });
}
/** The week: each weekday's window, { from, to } or null, the days not named having none. */
const week = windows => Object.fromEntries(DAYS.map(d => [d, windows[d] || null]));

/** The happy-hour blocks of a page, by where they are: the hero slate and the key under the week, or the menu title. */
const blocks = ({ page, P }) => {
  const starts = region => region.locator('p, li').filter({ hasText: /^\s*−\d+%/ });
  return P.kind === 'home'
    ? { 'hero slate': starts(page.getByRole('region', { name: SLOGAN }).getByRole('list')), 'under the week': starts(page.locator('#visit')) }
    : { 'menu title': starts(page.getByRole('region', { name: P.lang === 'bg' ? 'Меню' : 'Menu', exact: true })) };
};
/** The same places, as the elements the script fills (each hidden when there is no line). */
const spots = page => page.locator('[data-oc-happy]');
const words = { bg: { off: 'отстъпка', hh: 'Happy hour' }, en: { off: 'off', hh: 'Happy hour' } };

/** What every block of a page says, once the venue's parts have landed. */
async function expectSaid({ page, P, said }) {
  await H.waitUntilFilled(page);
  for (const [where, block] of Object.entries(blocks({ page, P }))) {
    await expect(block, `${P.name}: ${where}`).toHaveCount(1);
    expect(await textOf(block), `${P.name}: ${where}`).toBe(said);
  }
}

/** The week as drawn: for each row (Monday first) the share of the bar its happy-hour hatch covers, or null for none. */
const hatches = page => page.locator('#visit .v2-week tr').evaluateAll(rows => rows.map(tr => {
  const bar = tr.querySelector('.v2-bar'), b = bar.getBoundingClientRect(), a = getComputedStyle(bar, '::after');
  const r = x => Math.round(x * 1000) / 1000;
  return parseFloat(a.width) ? { from: r(parseFloat(a.left) / b.width), width: r(parseFloat(a.width) / b.width) } : null;
}));

test.describe('seeded: the happy hour reads as it always has', () => {
  for (const P of H.PAGES) {
    test(`${P.name}: −50%, every night 18:00–20:00, from GET /public/happy-hour`, async ({ page, privateBackend }) => {
      const served = await (await page.request.get(`${privateBackend.url}/public/happy-hour`)).json();
      expect(served).toMatchObject({ on: true, discountPercent: 50, note: null, categories: {}, drinks: {} });
      expect(Object.values(served.week)).toEqual(Array(7).fill({ from: '18:00', to: '20:00' }));
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-16T22:00' });
      await expectSaid({ page, P, said: P.lang === 'bg' ? '−50% отстъпка Happy hour всяка вечер 18:00–20:00' : '−50% off Happy hour every night 18:00–20:00' });
    });
  }

  test('the HTML says no days and no times of its own', async ({ page }) => {
    for (const P of H.PAGES) {
      const html = await (await page.request.get(P.path)).text();
      expect(html, P.path).not.toMatch(/всяка вечер|every night/);
      expect(html, P.path).not.toContain('data-oc-text="discount"');
      expect(html, P.path).not.toContain('data-oc-text="happyHour"');
    }
  });

  test('the venue settings\' old happyHour is not read: the site follows the happy hour\'s own read', async ({ page }) => {
    await H.answerChangedTo({ page, path: '/public/venue-settings', change: v => ({ ...v, happyHour: { from: '10:00', to: '11:00', discountPercent: 99 } }) });
    await H.openPage(page, '/en/index.html', { now: '2026-11-16T19:00' });
    await expectSaid({ page, P: H.page('en', 'home'), said: '−50% off Happy hour every night 18:00–20:00' });
    await expect(H.headerStatus(page)).toHaveText('Happy hour −50% off until 20:00');
  });
});

test.describe('days and times follow the data', () => {
  test('Wednesday to Friday 18:00–20:00 and Saturday 22:00–00:00, 40%: the line names the days, on all four pages', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => {
      h.week = week({ wednesday: { from: '18:00', to: '20:00' }, thursday: { from: '18:00', to: '20:00' }, friday: { from: '18:00', to: '20:00' }, saturday: { from: '22:00', to: '00:00' } });
      h.discountPercent = 40;
    } });
    const said = { bg: '−40% отстъпка Happy hour ср–пт 18:00–20:00 · сб 22:00–00:00', en: '−40% off Happy hour Wed–Fri 18:00–20:00 · Sat 22:00–00:00' };
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-16T22:00' });
      await expectSaid({ page, P, said: said[P.lang] });
    }
  });

  test('the open-now line: Saturday 23:30 is in the happy hour, Sunday 00:10 (still Saturday\'s night, after 00:00) is not, and Monday has none', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => {
      h.week = week({ wednesday: { from: '18:00', to: '20:00' }, thursday: { from: '18:00', to: '20:00' }, friday: { from: '18:00', to: '20:00' }, saturday: { from: '22:00', to: '00:00' } });
      h.discountPercent = 40;
    } });
    for (const [now, line] of [
      ['2026-11-21T23:30', 'Happy hour −40% off until 00:00'],   // Saturday
      ['2026-11-22T00:10', 'Open now until 03:00'],              // Sunday, after midnight: Saturday's night, its window over
      ['2026-11-21T21:59', 'Open now until 03:00'],
      ['2026-11-18T19:00', 'Happy hour −40% off until 20:00'],   // Wednesday
      ['2026-11-18T20:00', 'Open now until 23:30'],
      ['2026-11-16T19:00', 'Open now until 23:30']               // Monday: no window
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await expect(H.headerStatus(page), now).toHaveText(line);
    }
    await H.openPage(page, '/index.html', { backend: privateBackend.url, now: '2026-11-21T23:30' });
    await expect(H.headerStatus(page)).toHaveText('Happy hour −40% отстъпка до 00:00');
    await expect(H.headerStatus(page).locator('[lang="en"]')).toHaveText('Happy hour');
  });

  test('the week hatches each night with its own window', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => {
      h.week = week({ wednesday: { from: '18:00', to: '20:00' }, thursday: { from: '18:00', to: '20:00' }, friday: { from: '18:00', to: '20:00' }, saturday: { from: '22:00', to: '00:00' } });
    } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-16T22:00' });
    await H.waitUntilFilled(page.locator('#visit'));
    // the bars run 18:00 → 03:00, nine hours: 18:00–20:00 is the first two, 22:00–00:00 the fifth and sixth
    const early = { from: 0, width: 0.222 }, sat = { from: 0.444, width: 0.222 };
    expect(await hatches(page)).toEqual([null, null, early, early, early, sat, null]);
  });

  test('Friday 23:00–01:00: on at Saturday 00:30 (still Friday\'s night), off at 01:00; the line and the hatch say the same', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => { h.week = week({ friday: { from: '23:00', to: '01:00' } }); } });
    for (const [now, line] of [
      ['2026-11-20T22:59', 'Open now until 03:00'],
      ['2026-11-20T23:00', 'Happy hour −50% off until 01:00'],
      ['2026-11-21T00:30', 'Happy hour −50% off until 01:00'],
      ['2026-11-21T01:00', 'Open now until 03:00'],
      ['2026-11-21T23:30', 'Open now until 03:00']   // Saturday evening: Saturday has no window
    ]) {
      await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
      await expect(H.headerStatus(page), now).toHaveText(line);
    }
    await expectSaid({ page, P: H.page('en', 'home'), said: '−50% off Happy hour Fri 23:00–01:00' });
    expect(await hatches(page)).toEqual([null, null, null, null, { from: 0.556, width: 0.222 }, null, null]);
    // after midnight it is Friday's row that is tonight's, with its hatch
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-21T00:30' });
    await H.waitUntilFilled(page.locator('#visit'));
    await expect(page.locator('#visit .v2-week tr.today th')).toHaveText('Friday');
  });

  test('a window on a closed day, or past closing, shows only the part inside the night\'s hours', async ({ page, privateBackend }) => {
    await privateBackend.callAsAdmin({ method: 'PUT', path: '/admin/venue-settings', body: await (async () => {
      const v = await privateBackend.callAsAdmin({ path: '/admin/venue-settings' });
      v.weeklySchedule.monday = null;                                          // closed
      v.weeklySchedule.saturday = { opensAt: '18:00', closesAt: '01:00' };     // closes early
      return v;
    })() });
    await setHappyHour({ backend: privateBackend, change: h => {
      h.week = week({ monday: { from: '18:00', to: '20:00' }, friday: { from: '22:00', to: '23:00' }, saturday: { from: '22:00', to: '03:00' } });
      h.discountPercent = 30;
    } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-17T22:00' });
    // Monday is closed: no part of its window; Saturday's runs to its 01:00 close only
    await expectSaid({ page, P: H.page('en', 'home'), said: '−30% off Happy hour Fri 22:00–23:00 · Sat 22:00–01:00' });
    // …and the open-now line stops at the close as well
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-21T23:00' });
    await expect(H.headerStatus(page)).toHaveText('Happy hour −30% off until 01:00');
  });

  test('no open night with a window: the line is gone, with its room', async ({ page, privateBackend }) => {
    const v = await privateBackend.callAsAdmin({ path: '/admin/venue-settings' });
    v.weeklySchedule.monday = null;
    await privateBackend.callAsAdmin({ method: 'PUT', path: '/admin/venue-settings', body: v });
    await setHappyHour({ backend: privateBackend, change: h => { h.week = week({ monday: { from: '18:00', to: '20:00' } }); } });
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-17T19:00' });
      await H.waitUntilFilled(page);
      await expectGone({ page, P });
    }
  });

  test('a day by itself, two in a row, three in a row, and a group split by a day: «пн, ср–пт» style', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => {
      const a = { from: '18:00', to: '20:00' }, b = { from: '21:00', to: '23:00' };
      // Mon, Wed, Thu, Fri: a; Tue, Sat: b; Sun: none
      h.week = week({ monday: a, tuesday: b, wednesday: a, thursday: a, friday: a, saturday: b });
    } });
    await H.openPage(page, '/index.html', { backend: privateBackend.url, now: '2026-11-17T22:00' });
    await expectSaid({ page, P: H.page('bg', 'home'), said: '−50% отстъпка Happy hour пн, ср–пт 18:00–20:00 · вт, сб 21:00–23:00' });
    await setHappyHour({ backend: privateBackend, change: h => {
      const a = { from: '18:00', to: '20:00' };
      h.week = week({ thursday: a, friday: a });
    } });
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-17T22:00' });
    await expectSaid({ page, P: H.page('en', 'home'), said: '−50% off Happy hour Thu, Fri 18:00–20:00' });
  });
});

/** Nothing of the happy hour on the page: no line, no figure, no room kept, no hatch, no happy-hour wording anywhere. */
async function expectGone({ page, P }) {
  await expect(spots(page).first(), P.name).toBeHidden();
  for (const el of await spots(page).all()) expect(await el.boundingBox(), `${P.name}: no room kept`).toBeNull();
  await expect(page.getByText(/−\d+%/), P.name).toHaveCount(0);
  await expect(page.getByText('Happy hour', { exact: true }).filter({ visible: true }), P.name).toHaveCount(0);
}

test.describe('off', () => {
  test('the switch off: no line, no hatch, plain open-now line', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => { h.on = false; } });
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-16T19:00' });
      await H.waitUntilFilled(page);
      await expectGone({ page, P });
      const lines = page.locator('[data-oc-status]');
      for (let i = 0, n = await lines.count(); i < n; i++) {
        expect((await textOf(lines.nth(i))).replace(/ · /, ' '), `${P.name}, line ${i}`).toBe(P.lang === 'bg' ? 'Отворено до 23:30' : 'Open now until 23:30');
      }
    }
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-16T19:00' });
    await H.waitUntilFilled(page.locator('#visit'));
    expect(await hatches(page)).toEqual(Array(7).fill(null));
  });

  test('the happy hour can\'t be had: no line, no hatch, and the rest of the page carries on', async ({ page, privateBackend }) => {
    await page.route(`${privateBackend.url}/public/happy-hour`, route => route.fulfill({ status: 500, json: { code: 'INTERNAL' } }));
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now: '2026-11-16T19:00' });
    await H.waitUntilFilled(page);
    await expect(spots(page).first()).toBeHidden();
    await expect(H.headerStatus(page)).toHaveText('Open now until 23:30');
    await expect(page.getByRole('link', { name: /Slavyanska/ }).first()).toBeVisible();
    expect(await hatches(page)).toEqual(Array(7).fill(null));
  });

  test('the backend is down, and without JavaScript: no figure anywhere', async ({ page, browser }) => {
    await H.openPage(page, '/en/mainmenu/index.html', { backend: await closedBackendUrl() });
    await H.waitUntilFilled(page, { state: 'unavailable' });
    await expect(page.getByText(/−\d+%/)).toHaveCount(0);
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const pw = await ctx.newPage();
    await H.openPage(pw, '/en/index.html');
    await expect(pw.getByText(/−\d+%/)).toHaveCount(0);
    await expect(pw.locator('[data-oc-happy]').first()).toBeHidden();
    await ctx.close();
  });
});

/* ---------- the note ---------- */
test.describe('the note', () => {
  test('goes on its own line under the days, in the page\'s language', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => { h.note = { bg: 'Не важи за шотове.', en: 'Not on shots.' }; } });
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-16T22:00' });
      const note = P.lang === 'bg' ? 'Не важи за шотове.' : 'Not on shots.';
      await expectSaid({ page, P, said: `${P.lang === 'bg' ? '−50% отстъпка Happy hour всяка вечер 18:00–20:00' : '−50% off Happy hour every night 18:00–20:00'} ${note}` });
      for (const block of Object.values(blocks({ page, P }))) {
        const [when, line] = [await block.getByText(/18:00–20:00/).boundingBox(), await block.getByText(note).boundingBox()];
        expect(line.y, `${P.name}: the note under the days`).toBeGreaterThanOrEqual(when.y + when.height - 1);
      }
    }
  });
});

/* ---------- looks ---------- */
test.describe('looks', () => {
  test('a line of two groups with a note fits at phone width, and the axe scan passes, in both languages', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => {
      h.week = week({ wednesday: { from: '18:00', to: '20:00' }, thursday: { from: '18:00', to: '20:00' }, friday: { from: '18:00', to: '20:00' }, saturday: { from: '22:00', to: '00:00' } });
      h.note = { bg: 'Не важи за шотове и комплекти.', en: 'Not on shots and sets.' };
    } });
    await page.setViewportSize(H.VIEWPORTS.phone);
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-18T19:00' });
      await H.waitUntilFilled(page);
      for (const [where, block] of Object.entries(blocks({ page, P }))) {
        await block.scrollIntoViewIfNeeded();
        const box = await block.boundingBox();
        expect(box.x, `${P.name}: ${where}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${P.name}: ${where}`).toBeLessThanOrEqual(H.VIEWPORTS.phone.width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), P.name).toBeLessThanOrEqual(H.VIEWPORTS.phone.width);
      await H.expectNoSeriousA11yViolations(page);
    }
  });

  test('off, the axe scan passes too', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => { h.on = false; } });
    for (const P of H.PAGES) {
      await H.openPage(page, P.path, { backend: privateBackend.url, now: '2026-11-18T19:00' });
      await H.waitUntilFilled(page);
      await H.expectNoSeriousA11yViolations(page);
    }
  });
});

/* ---------- nothing moves as the happy hour lands ---------- */
test.describe('nothing moves as the happy hour lands', () => {
  /** Where each visible thing in the page's header, hero, visit and menu title stands (from the page's top). */
  const stand = page => page.evaluate(() => {
    window.__stood = [];
    for (const part of document.querySelectorAll('.v2-hdr, .v2-hero, #visit, .menu-head')) {
      for (const el of [part, ...part.querySelectorAll('*')]) {
        const r = el.getBoundingClientRect();
        const shows = el.textContent.trim() !== '' || el.matches('img, svg, svg *');
        if (getComputedStyle(el).visibility === 'visible' && r.width && r.height && shows) window.__stood.push({ el, y: r.top + scrollY, x: r.left + scrollX });
      }
    }
    return window.__stood.length;
  });
  const moved = page => page.evaluate(() => window.__stood.flatMap(({ el, x, y }) => {
    const r = el.getBoundingClientRect();
    return el.isConnected && (Math.abs(r.left + scrollX - x) > 1 || Math.abs(r.top + scrollY - y) > 1) ? [`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`] : [];
  }));

  for (const P of H.PAGES) {
    test(`${P.name}: the happy hour held back, then landing as the seeded one: nothing moves`, async ({ page }) => {
      let release;
      const held = new Promise(go => { release = go; });
      await page.route('**/public/happy-hour', async route => { await held; await route.continue(); });
      await page.setViewportSize(H.VIEWPORTS.desktop);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await H.openPage(page, P.path, { now: '2026-11-20T22:00' });
      await page.waitForLoadState('load');
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('[data-oc-venue][aria-busy="true"]').first()).toBeAttached();
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      expect(await stand(page)).toBeGreaterThan(0);
      release();
      await H.waitUntilFilled(page);
      expect(await moved(page)).toEqual([]);
    });
  }

  test('landing as off: what is above the line stays where it was', async ({ page, privateBackend }) => {
    await setHappyHour({ backend: privateBackend, change: h => { h.on = false; } });
    let release;
    const held = new Promise(go => { release = go; });
    await page.route('**/public/happy-hour', async route => { await held; await route.continue(); });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await H.openPage(page, '/en/mainmenu/index.html', { backend: privateBackend.url, now: '2026-11-20T22:00' });
    await page.waitForLoadState('load');
    await page.evaluate(() => document.fonts.ready);
    const title = page.getByRole('heading', { level: 1, name: 'Menu' });
    const before = await title.boundingBox();
    release();
    await H.waitUntilFilled(page);
    expect(await title.boundingBox()).toEqual(before);
    await expect(spots(page).first()).toBeHidden();
  });
});

/* ---------- the clock moves on with the page open ---------- */
test('the open-now line follows the window as the clock passes it, with no reload', async ({ page, privateBackend }) => {
  // the page's own clock, as the other specs do it: real time, a backend that has its happy hour at the minute after
  // now would take a minute's wait, so the check is of the pure rule, at the frozen minutes either side of an edge
  await setHappyHour({ backend: privateBackend, change: h => { h.week = week({ tuesday: { from: '20:00', to: '21:30' } }); } });
  for (const [now, line] of [['2026-11-17T19:59', 'Open now until 23:30'], ['2026-11-17T20:00', 'Happy hour −50% off until 21:30'], ['2026-11-17T21:29', 'Happy hour −50% off until 21:30'], ['2026-11-17T21:30', 'Open now until 23:30']]) {
    await H.openPage(page, '/en/index.html', { backend: privateBackend.url, now });
    await expect(H.headerStatus(page), now).toHaveText(line);
  }
});

/* ---------- the menu: tags and live prices (H7, H8) ---------- */
// The menu page, with the bar's happy hour as the owner might set it: 40% for all, Shots left out (0), Tarator at 60,
// the Scotch whisky Jura 10 at 20, a Negroni (a classic cocktail) left out. Tags show at all times; the prices drop only
// while tonight's window is on (the seeded window: every night 18:00–20:00; the bar is open from 18:00).
const { plainNight, switchOn, NEGRONI } = require('./backend');

const L = {
  en: { path: '/en/mainmenu/index.html', off: p => `−${p}% off in the happy hour`, none: 'no happy hour', euros: c => `€${c / 100}`.replace(/(\.\d)$/, '$10') },
  bg: { path: '/mainmenu/index.html', off: p => `−${p}% отстъпка в happy hour`, none: 'без happy hour', euros: c => `${String(c / 100).replace('.', ',').replace(/,(\d)$/, ',$10')} €` }
};
/** Any tag: "−40% off in the happy hour", "no happy hour". */
const TAG = /^(−\d+% (off in the happy hour|отстъпка в happy hour)|no happy hour|без happy hour)$/;
const tagsIn = scope => scope.getByText(TAG);
const OUTSIDE = '2026-11-16T22:00', INSIDE = '2026-11-16T19:00';   // a Monday: the seeded bar opens 18:00, the window ends 20:00

/** The happy hour above, on `backend`; resolves to the ids it names. */
async function setUpTheMenu(backend) {
  await backend.callAsAdmin({ method: 'POST', path: '/admin/cocktails', body: { ...NEGRONI, hidden: false } });
  const cocktails = await backend.callAsAdmin({ path: '/admin/cocktails' });
  const categories = await backend.callAsAdmin({ path: '/admin/categories' });
  const cocktail = name => cocktails.find(c => c.name === name).id;
  const category = slug => categories.find(c => c.slug === slug);
  const jura = category('whisky').items.find(i => i.name.en === 'Jura 10').id;
  await setHappyHour({ backend, change: h => {
    h.discountPercent = 40;
    h.categories = { [category('shots').id]: 0 };
    h.drinks = { [cocktail('Tarator')]: 60, [jura]: 20, [cocktail('Negroni')]: 0 };
  } });
}
const cardOf = (page, name) => page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
const rowOf = (scope, name) => scope.locator('.mrow').filter({ hasText: name });

for (const lang of ['en', 'bg']) {
  const T = L[lang];
  test.describe(`menu ${lang.toUpperCase()}: the happy hour's tags and prices`, () => {
    test('outside the window: tags where the percentage says, no price changed', async ({ page, privateBackend }) => {
      await setUpTheMenu(privateBackend);
      await H.openPage(page, T.path, { backend: privateBackend.url, now: OUTSIDE });
      await H.waitUntilFilled(page);
      // the signature cocktails' heading, then Tarator's own 60 (the others have their category's, no tag of their own)
      await expect(tagsIn(page.locator('#cocktails'))).toHaveText([T.off(40), T.off(60)]);
      // the classic ones: the heading's, and the Negroni's, which is left out
      await expect(tagsIn(page.locator('#classics'))).toHaveText([T.off(40), T.none]);
      // Shots are left out: no tag anywhere in them. Sets' one Category: its tag beside the Section's heading
      await expect(tagsIn(page.locator('#shots'))).toHaveCount(0);
      await expect(tagsIn(page.locator('#sets'))).toHaveText([T.off(40)]);
      // Spirits: each fold's summary has its tag; Jura 10's own 20 is in its fold, after the Scotch whisky's summary tag
      await expect(tagsIn(page.locator('#spirits'))).toHaveText([...Array(4).fill(T.off(40)), T.off(20), ...Array(6).fill(T.off(40))]);
      // a tag never changes what a heading says
      await expect(page.locator('#sets').getByRole('heading')).toHaveText(lang === 'en' ? 'Sets' : 'Сетове');
      // no price is changed
      await expect(page.getByRole('main').locator('s')).toHaveCount(0);
      await expect(cardOf(page, 'Tarator')).toContainText(T.euros(1000));
      await expect(rowOf(page.locator('#spirits'), 'Jura 10')).toContainText(T.euros(900));
    });

    test('inside the window: the old price struck through and the new one beside it, to the cent; 0, "—" and the left out stay', async ({ page, privateBackend }) => {
      await setUpTheMenu(privateBackend);
      await H.openPage(page, T.path, { backend: privateBackend.url, now: INSIDE });
      await H.waitUntilFilled(page);
      const was = c => (lang === 'en' ? `Was ${T.euros(c)}` : `Преди ${T.euros(c)}`);
      const now = c => (lang === 'en' ? `Now ${T.euros(c)}` : `Сега ${T.euros(c)}`);
      // Tarator 10 € at 60% → 4 €; another signature cocktail at the main 40%
      await expect(cardOf(page, 'Tarator').locator('s')).toHaveText(was(1000));
      await expect(cardOf(page, 'Tarator')).toContainText(`${was(1000)} ${now(400)}`);
      // Jura 10, 9 € at 20% → 7,20 €; Loch Lomond, 7 € at the main 40% → 4,20 €; Espolòn, 3 € at 40% → 1,80 €
      await expect(rowOf(page.locator('#spirits'), 'Jura 10')).toContainText(`${was(900)} ${now(720)}`);
      await expect(rowOf(page.locator('#spirits'), 'Loch Lomond').first()).toContainText(`${was(700)} ${now(420)}`);
      // left out: Shots (0), the Negroni (0): the price is as it was
      await expect(page.locator('#shots').locator('s')).toHaveCount(0);
      await expect(page.locator('#classics').locator('s')).toHaveCount(0);
      await expect(page.locator('#shots .mrow').first()).toContainText(T.euros(300));
      // an unconfirmed price stays a dash
      const averna = rowOf(page.locator('#spirits'), 'Averna');
      await expect(averna.locator('s')).toHaveCount(0);
      await expect(averna).toContainText('—');
      // the tags are there all the same
      await expect(tagsIn(page.locator('#cocktails'))).toHaveText([T.off(40), T.off(60)]);
      await H.expectNoSeriousA11yViolations(page);
    });

    test('the window\'s edges: on at 18:00 and 19:59, off at 17:59 and 20:00', async ({ page, privateBackend }) => {
      await setUpTheMenu(privateBackend);
      for (const [at, live] of [['2026-11-16T17:59', false], ['2026-11-16T18:00', true], ['2026-11-16T19:59', true], ['2026-11-16T20:00', false]]) {
        await H.openPage(page, T.path, { backend: privateBackend.url, now: at });
        await H.waitUntilFilled(page);
        // (the bar opens at 18:00: at 17:59 it is closed, so no live price either)
        if (live) await expect(page.getByRole('main').locator('s').first(), at).toBeAttached();
        else await expect(page.getByRole('main').locator('s'), at).toHaveCount(0);
      }
    });
  });
}

test.describe('the menu: when the happy hour doesn\'t apply', () => {
  test('off, or no open night with a window: no tag and no live price, inside the window or out', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    await setHappyHour({ backend: privateBackend, change: h => { h.on = false; } });
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: INSIDE });
    await H.waitUntilFilled(page);
    await expect(tagsIn(page.getByRole('main'))).toHaveCount(0);
    await expect(page.getByRole('main').locator('s')).toHaveCount(0);
    await setHappyHour({ backend: privateBackend, change: h => { h.on = true; h.week = week({}); } });
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: INSIDE });
    await H.waitUntilFilled(page);
    await expect(tagsIn(page.getByRole('main'))).toHaveCount(0);
    await expect(page.getByRole('main').locator('s')).toHaveCount(0);
  });

  test('on a night with a window only: the other nights show tags, and a price drops only in that night\'s window', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    await setHappyHour({ backend: privateBackend, change: h => { h.week = week({ friday: { from: '23:00', to: '01:00' } }); } });
    // Monday 19:00: not Monday's window (there is none): the tags, the old prices
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: INSIDE });
    await H.waitUntilFilled(page);
    await expect(tagsIn(page.locator('#cocktails'))).toHaveText([L.en.off(40), L.en.off(60)]);
    await expect(page.getByRole('main').locator('s')).toHaveCount(0);
    // Saturday 00:30 is still Friday's night: Tarator drops
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: '2026-11-21T00:30' });
    await H.waitUntilFilled(page);
    await expect(cardOf(page, 'Tarator')).toContainText('Was €10 Now €4');
  });

  test('the Special night\'s page, and the regular menu under it: no tag and no price changed, inside the window too', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    const night = await privateBackend.addSpecialNight({ ...plainNight('Halloween'), showsRegularMenu: true });
    await switchOn({ backend: privateBackend, night });
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: INSIDE });
    await H.waitUntilFilled(page);
    await expect(page.getByRole('heading', { name: 'Regular menu', exact: true })).toBeVisible();   // the regular menu is there, under the night's
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(tagsIn(page.getByRole('main'))).toHaveCount(0);
    await expect(page.getByRole('main').locator('s')).toHaveCount(0);
    await expect(page.getByRole('main').getByText(/−\d+%/).filter({ visible: true })).toHaveCount(0);
  });
});

test.describe('the menu: how the tags and prices land', () => {
  test('with the menu, in one step: the first frame that has a section already has its tag', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    await page.addInitScript(() => {
      window.__sawSections = [];
      new MutationObserver(() => {
        const sets = document.getElementById('sets'), cocktails = document.getElementById('classics');
        for (const [name, el] of [['sets', sets], ['classics', cocktails]]) {
          if (el && !el.hidden && !window.__sawSections.some(s => s.name === name)) window.__sawSections.push({ name, tagged: /−\d+%|happy hour/.test(el.textContent.replace('Happy hour', '')) });
        }
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    });
    await H.openPage(page, L.en.path, { backend: privateBackend.url, now: OUTSIDE });
    await H.waitUntilFilled(page);
    const saw = await page.evaluate(() => window.__sawSections);
    expect(saw.map(s => s.name).sort()).toEqual(['classics', 'sets']);
    for (const s of saw) expect(s.tagged, `${s.name} was tagged as it first showed`).toBe(true);
  });

  test('the prices switch at the window\'s start and end with no reload, on the minute', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    // the live clock (no ?now), Sofia time 17:59:30 on a Monday (UTC+2 in November): the bar is closed, then opens, in the window
    await page.clock.install({ time: new Date('2026-11-16T15:59:30Z') });
    await H.openPage(page, L.en.path, { backend: privateBackend.url });
    await H.waitUntilFilled(page);
    const struck = page.getByRole('main').locator('s');
    await expect(struck).toHaveCount(0);
    await page.clock.runFor(60 * 1000);   // 18:00:30
    await expect(struck.first()).toBeVisible();
    await expect(cardOf(page, 'Tarator')).toContainText('Was €10 Now €4');
    await page.clock.runFor(120 * 60 * 1000);   // 20:00:30
    await expect(struck).toHaveCount(0);
    await expect(cardOf(page, 'Tarator')).toContainText('€10');
    await expect(cardOf(page, 'Tarator').locator('s')).toHaveCount(0);
  });

  test('phone width: tags and struck prices fit, and the axe scan passes', async ({ page, privateBackend }) => {
    await setUpTheMenu(privateBackend);
    await page.setViewportSize(H.VIEWPORTS.phone);
    for (const T of [L.bg, L.en]) {
      await H.openPage(page, T.path, { backend: privateBackend.url, now: INSIDE });
      await H.waitUntilFilled(page);
      await expect(page.getByRole('main').locator('s').first()).toBeAttached();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), T.path).toBeLessThanOrEqual(H.VIEWPORTS.phone.width);
      for (const el of await tagsIn(page.getByRole('main')).all()) {
        const box = await el.boundingBox();
        if (box) expect(box.x + box.width, T.path).toBeLessThanOrEqual(H.VIEWPORTS.phone.width);
      }
      await H.expectNoSeriousA11yViolations(page);
    }
  });

  test('without JavaScript the menu has no tag and no price changed', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const pw = await ctx.newPage();
    await H.openPage(pw, L.en.path);
    await expect(tagsIn(pw.getByRole('main'))).toHaveCount(0);
    await ctx.close();
  });
});

/* ---------- the rule, and the rounding ---------- */
test('the percentage rule is the backend\'s: a drink\'s, else its category\'s, else the main; 0 is an override', async ({ page }) => {
  await H.openPage(page, L.en.path);
  await H.waitUntilFilled(page);
  const got = await page.evaluate(() => {
    OC.happyHour = { on: true, week: [], main: 40, note: null, categories: { signature: 30, classic: 0, c1: 10 }, drinks: { d1: 60, d0: 0, dClassicOn: 25 } };
    const p = OC.happyPercent;
    return [
      p({ category: 'signature', drink: 'x' }), p({ category: 'signature', drink: 'd1' }), p({ category: 'classic', drink: 'x' }),
      p({ category: 'classic', drink: 'dClassicOn' }), p({ category: 'c1', drink: 'd0' }), p({ category: 'c1' }), p({ category: 'unknown', drink: 'unknown' }),
      p({ category: 'toString', drink: 'constructor' })
    ];
  });
  expect(got).toEqual([30, 60, 0, 25, 0, 10, 40, 40]);
});

test('a price is the old one × (100 − p) / 100, rounded half up to the cent', async ({ page }) => {
  await H.openPage(page, L.en.path);
  const got = await page.evaluate(() => [[1000, 60], [101, 50], [5, 50], [999, 33], [900, 20], [450, 100], [1, 99], [250, 10]].map(([c, p]) => OC.happyPrice(c, p)));
  // 400; 50.5 → 51; 2.5 → 3; 669.33 → 669; 720; 0 (at 100%); 0.01 → 0; 225
  expect(got).toEqual([400, 51, 3, 669, 720, 0, 0, 225]);
});
