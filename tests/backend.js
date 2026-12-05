// The backend in the browser suite. The site fetches the bar's changing content (today the Saturday gig list) from its
// backend (backend/), so the suite runs real ones: the real composition root on an in-memory MongoDB, filled by the
// seed, with its clock stopped (backend/tests/support/browser-backend.ts). Never a real database, and the backend
// gets no test-only routes: tests change its data the way the admin panel does, through the admin API.
//
//   the shared backend     one for the whole run, started before the first test and stopped after the last
//                          (tests/shared-backend.js), for checks that only read. H.openPage points every page at it
//                          unless told otherwise.
//   a private backend      one per test, from the `privateBackend` fixture below, for a test that adds content, moves
//                          the clock or spends the login rate limit, so it never disturbs the tests running beside it.
//   closedBackendUrl()     an address nothing answers at: the backend is down.
//   a hanging backend      one per test, from the `hangingBackendUrl` fixture below: it takes every request and never
//                          answers.
//
// A page is pointed at a backend with window.OC_API, set before js/main.js runs (see H.openPage), never through the
// URL. A spec that needs a private backend takes `test` from here instead of from @playwright/test.
//
// Each backend's MongoDB keeps ~200 MB of data in a temp folder. The suite makes that folder and removes it once the
// backend's process has gone, however it went: stopped, ended outright, or crashed.
'use strict';
const { test: base, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { freePort } = require('../backend/tests/support/free-port.ts');
const { ADMIN_PASSWORD } = require('../backend/tests/support/valid-env.ts');
// The moment every backend in the suite starts at, the backend's own tests' moment too: Sunday 22 November 2026, 01:30
// in Sofia, still Saturday's ServiceNight. Both Events the seed loads (31 October, 7 November) are past by then, so
// the shared backend lists no upcoming Events; a test that needs some adds them to a private backend.
const { TEST_INSTANT } = require('../backend/tests/support/test-instant.ts');

const BACKEND_DIR = path.resolve(__dirname, '..', 'backend');

const SOFIA_WALL_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
/**
 * The suite's moment, or `ms` after it, on Sofia's wall clock as the page's ?now= takes it: suiteTime() is
 * '2026-11-22T01:30'. Where the page's clock and a backend's must agree, open the page with { now: suiteTime(ms) },
 * ms being how far that backend's clock has been moved on.
 */
function suiteTime(ms = 0) {
  const at = Object.fromEntries(SOFIA_WALL_CLOCK.formatToParts(Date.parse(TEST_INSTANT) + ms).map(p => [p.type, p.value]));
  return `${at.year}-${at.month}-${at.day}T${at.hour}:${at.minute}`;
}

const BACKEND_ARGS = ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'tests/support/browser-backend.ts', '--now', TEST_INSTANT];
/** What a backend prints once it is seeded and listening. */
const READY = /Backend for the browser suite: (?<url>http:\/\/\S+)/;

/** The shared backend's base URL: in process.env.OC_BACKEND_URL, which the test workers inherit from the run. */
function sharedBackendUrl() {
  const url = process.env.OC_BACKEND_URL;
  if (!url) throw new Error('No shared backend: run the suite through playwright.config.js, which starts it');
  return url;
}

/** A base URL nothing listens on (the backend's own freePort()), so a request is refused at once. */
async function closedBackendUrl() {
  return `http://127.0.0.1:${await freePort()}`;
}

/** A backend that hangs: it takes every request and never answers. Resolves to { url, stop() }. */
async function startHangingBackend() {
  const server = http.createServer(() => { /* never answers */ });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    stop() {
      server.closeAllConnections();
      return new Promise(resolve => server.close(resolve));
    }
  };
}

/** A wide picture to give a Special night as its Banner: the site's link-preview image, 1200 × 630, and its words. */
const BANNER = path.resolve(__dirname, '..', 'assets', 'share', 'oscar-club.jpg');
const BANNER_ALT = { bg: 'Оскар клуб: барът вечер', en: 'Oscar Club: the bar at night' };

/** How long a private backend may take to start, MongoDB and the seed, on a busy machine. */
const STARTUP_LIMIT = 50_000;
/** How long it may take to stop once asked, before it is ended outright. */
const STOP_LIMIT = 10_000;

/**
 * Starts a backend of the caller's own: a fresh in-memory MongoDB, seeded, its clock at the suite's moment
 * (suiteTime()). Resolves to
 *   url                 its base URL, for H.openPage(page, path, { backend: url })
 *   password            the test-only admin password it accepts (backend/tests/support/valid-env.ts)
 *   logIn()             a session token, from POST /auth/login, for an Authorization: Bearer header
 *   callAsAdmin({ method, path, body })
 *                       any admin call, signed in, as the admin panel makes it: resolves to the answer's body (null
 *                       when it has none). method is 'GET' unless given; body is sent as JSON. E.g.
 *                         callAsAdmin({ method: 'PUT', path: `/admin/events/${id}`, body })
 *                       An answer other than 2xx throws an Error that carries it, as `status` and `body` (parsed), so
 *                       a test about a refusal reads them:
 *                         await expect(callAsAdmin({ … })).rejects.toMatchObject({ status: 400, body: { code: 'VALIDATION_FAILED' } })
 *   uploadAsAdmin({ method, path, fields, file })
 *                       a form upload, signed in, as the admin panel sends a photo with its details (#47): `fields` maps
 *                       each text field to its value ('alt.bg': '…'), an object being sent as JSON text (details: { … });
 *                       `file` is the picture, in the form's `file` field: a path on disk. method is 'POST' unless
 *                       given. Resolves and throws as callAsAdmin does. E.g.
 *                         uploadAsAdmin({ method: 'PUT', path: `/admin/special-nights/${id}`, fields: { details, 'alt.bg': …, 'alt.en': … }, file })
 *   addSpecialNight({ title, shortText, menu, showsRegularMenu, banner })
 *                       adds a Special night through POST /admin/special-nights, as the admin panel does, and resolves
 *                       to it as the backend answered ({ id, title, shortText, menu, showsRegularMenu, banner: { path,
 *                       width, height, alt } }): title { bg, en }; shortText { bg, en }, or null for none (the default);
 *                       menu (#48) { ownGroups, picks }, as the admin panel sends it (empty unless given);
 *                       showsRegularMenu (#59) true to show the regular menu under the night's own (not sent unless
 *                       given, as the admin panel before #59 sent none: off); banner { file, alt }: a path on disk
 *                       (BANNER, the site's 1200 × 630 link-preview image, unless given) and its alt text { bg, en }
 *                       (words of its own unless given)
 *   addEvents(...e)     adds Events through POST /admin/events, as the admin panel does: { date, title: { bg, en }, entryFee }
 *   advanceClock(ms)    moves its clock on (a session expiring, a ServiceNight ending), and resolves once it has
 *   stop()              ends it, and resolves once its database's folder is gone
 * A backend that isn't ready within `startupLimit` is ended (mongodb-memory-server's own watcher then ends its mongod)
 * and the promise rejects, once the folder is gone.
 */
async function startBackend({ startupLimit = STARTUP_LIMIT } = {}) {
  // the database's folder, named as mongodb-memory-server names its own
  const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'mongo-mem-'));
  const child = spawn(process.execPath, [...BACKEND_ARGS, '--db-path', dbPath], { cwd: BACKEND_DIR, stdio: ['ignore', 'pipe', 'inherit', 'ipc'] });
  const exited = new Promise(resolve => child.once('exit', resolve));
  // A backend that stops removes the folder itself; one that is ended outright or crashes can't, so it goes here, once
  // the process has. Its mongod can outlive it for a moment (on Linux and macOS, until mongodb-memory-server's watcher
  // ends it, within 2 s) and still hold the files: hence the retries.
  const removed = exited.then(() => fs.promises.rm(dbPath, { recursive: true, force: true, maxRetries: 10 }));

  const url = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', chunk => { out += chunk; const ready = READY.exec(out); if (ready) resolve(ready.groups.url); });
    exited.then(code => reject(new Error(`the backend stopped before it was ready (exit code ${code})`)));
    setTimeout(() => reject(new Error(`the backend wasn't ready within ${startupLimit / 1000} s`)), startupLimit).unref();
  }).catch(async error => { child.kill(); await removed; throw error; });

  const send = async (route, init = {}) => {
    // a form upload (FormData) goes with the type fetch gives it, which names its boundary; anything else as JSON
    const type = init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' };
    const res = await fetch(url + route, { ...init, headers: { ...type, ...init.headers } });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const refused = new Error(`${init.method || 'GET'} ${route} answered ${res.status}: ${JSON.stringify(body)}`);
      throw Object.assign(refused, { status: res.status, body });
    }
    return body;
  };
  const logIn = async () => (await send('/auth/login', { method: 'POST', body: JSON.stringify({ password: ADMIN_PASSWORD }) })).token;
  // signed in afresh for every call, so a clock moved on past a session's end never leaves a test with a stale token
  const callAsAdmin = async ({ method = 'GET', path: route, body }) => send(route, {
    method,
    headers: { Authorization: `Bearer ${await logIn()}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const uploadAsAdmin = async ({ method = 'POST', path: route, fields = {}, file }) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, typeof value === 'string' ? value : JSON.stringify(value));
    if (file !== undefined) form.append('file', new Blob([await fs.promises.readFile(file)]), path.basename(file));
    return send(route, { method, headers: { Authorization: `Bearer ${await logIn()}` }, body: form });
  };

  return {
    url,
    password: ADMIN_PASSWORD,
    logIn,
    callAsAdmin,
    uploadAsAdmin,
    addSpecialNight({ title, shortText = null, menu = { ownGroups: [], picks: [] }, showsRegularMenu, banner: { file = BANNER, alt = BANNER_ALT } = {} }) {
      const details = { title, shortText, menu, ...(showsRegularMenu === undefined ? {} : { showsRegularMenu }) };
      return uploadAsAdmin({ path: '/admin/special-nights', fields: { details, 'alt.bg': alt.bg, 'alt.en': alt.en }, file });
    },
    async addEvents(...events) {
      for (const body of events) await callAsAdmin({ method: 'POST', path: '/admin/events', body });
    },
    advanceClock(ms) {
      return new Promise(resolve => {
        child.once('message', resolve);
        child.send({ advanceClockBy: ms });
      });
    },
    async stop() {
      if (child.connected) child.disconnect();   // it stops itself when the channel closes
      const outright = setTimeout(() => child.kill(), STOP_LIMIT);
      await exited;
      clearTimeout(outright);
      await removed;
    }
  };
}

/* ---- Special nights, for the specs that switch them on and preview them (#49, #50) ---- */
/** A line of a night's own group, as the admin panel sends a new one. */
const nightLine = (bg, en, price, hidden = false) => ({ id: null, name: { bg, en }, note: null, price, hidden });
/**
 * A night with one line of its own (Отвара / Brew, 7 €, in a group Отвари / Potions), for addSpecialNight: `title` is
 * its title, { bg, en }, or one name for both languages.
 */
const plainNight = title => ({
  title: typeof title === 'string' ? { bg: title, en: title } : title,
  menu: { ownGroups: [{ id: null, name: { bg: 'Отвари', en: 'Potions' }, servingSize: null, items: [nightLine('Отвара', 'Brew', 700)] }], picks: [] }
});
/** Switch `night` on, on `backend`, as the admin panel's «Включи» does. */
const switchOn = ({ backend, night }) => backend.callAsAdmin({ method: 'POST', path: `/admin/special-nights/${night.id}/on` });
/** The English titles of the nights `backend` says are on. */
const titlesOn = async backend => (await backend.callAsAdmin({ path: '/admin/special-nights' })).filter(n => n.on).map(n => n.title.en);

/** A Negroni, a Classic cocktail, as the admin panel sends it (the seed has none), for a night to pick. */
const NEGRONI = {
  slug: 'negroni', name: 'Negroni', signature: false, slogan: null, description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin', volumeMl: 120, price: 900, accentColour: null, featured: false, hidden: false, position: 1
};
/** The ids of `backend`'s Cocktails and Categories, by their names (a Category's Bulgarian one), for a night to pick. */
async function idsOf(backend) {
  const cocktails = await backend.callAsAdmin({ path: '/admin/cocktails' });
  const categories = await backend.callAsAdmin({ path: '/admin/categories' });
  return Object.fromEntries([...cocktails.map(c => [c.name, c.id]), ...categories.map(c => [c.name.bg, c.id])]);
}

const test = base.extend({
  /** A backend of this test's own (see startBackend), stopped when the test ends. Only a test that names it
   *  starts one; it gets its own time limit, room to start and to stop on a busy machine. */
  privateBackend: [async ({}, use) => {
    const backend = await startBackend();
    try { await use(backend); } finally { await backend.stop(); }
  }, { timeout: STARTUP_LIMIT + STOP_LIMIT }],
  /** The base URL of a backend that hangs (see startHangingBackend), for this test's length. */
  hangingBackendUrl: async ({}, use) => {
    const backend = await startHangingBackend();
    try { await use(backend.url); } finally { await backend.stop(); }
  }
});

module.exports = {
  test, expect, suiteTime, sharedBackendUrl, closedBackendUrl, startBackend, BANNER, BANNER_ALT,
  nightLine, plainNight, switchOn, titlesOn, NEGRONI, idsOf
};
