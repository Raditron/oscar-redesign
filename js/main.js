/* Oscar Club — the one behaviour script. Progressive enhancement, but for one thing: all the content that comes from
   the backend is fetched by this script: the events (the Saturday gig list), the venue settings (hours, happy hour,
   contacts), the menu's categories (shots, sets, spirits), the cocktails (the menu's cards and classics, the home
   page's carousel and index) and the Special night that's on (#49: the menu page shows it in place of the regular
   menu, or, #59, above it). Without it, none of that shows: those parts of the page say the content isn't available
   and give the reservation phone. The rest, the fixed design copy, is complete without it.
   Loaded with `defer` on all four pages, after js/config.js, so the DOM is ready when it runs. No framework, no
   third-party code.

   Shared helpers on window.OC (use them from your region instead of re-implementing):
     OC.lang                  'bg' | 'en', from <html lang>
     OC.t({ bg, en })         the string for the current language (anything else is returned as is)
     OC.reducedMotion()       true when the visitor prefers reduced motion
     OC.toMin('18:00')        minutes since midnight → 1080
     OC.hours                 the week, Sofia time, from the venue settings: [{ d, open, close }], d 0 = Sunday … 6 =
                              Saturday, a closed day left out. close <= open means the night runs past midnight (Thu
                              02:00, Fri/Sat 03:00). null until the venue settings are in (and when they can't be had)
     OC.hoursFor(d)           that weekday's row of OC.hours (undefined on a closed day)
     OC.dayNames[lang][d]     weekday names, d 0 = Sunday
     OC.sofiaNow()            { d, m }: weekday (0 = Sunday) and minutes since midnight in Europe/Sofia,
                              whatever the visitor's own timezone. Honours the clock override below
     OC.nightOf(now?)         the weekday whose night it is. After midnight, until the previous night's late close,
                              that is still the previous day (Fri 01:30 → Thursday). Use it to mark "today" in the week
     OC.status(now?)          { state: 'open' | 'soon' | 'closed', label, detail, happy? } for the current language, or
                              null while the hours aren't known. 'soon' = closes within 45 minutes. Logic lifted from
                              the prototype (site.js), plus the happy hour (#24): during OC.happyHour the open line
                              says so ({ happy: true }). The rule for which night a moment belongs to (OC.nightOf, and
                              the same here) is the backend's ServiceNight, kept twice on purpose so the line can change
                              without asking the server; tests/11-night.spec.js runs the backend's cases against it
     OC.happyHour             { from: '18:00', to: '20:00', off: 50 }: every night, Sofia time, from the venue settings;
                              null until they are in
     OC.renderStatus(el)      fill one status element (see "status" below); OC.renderAllStatus() fills them all
     OC.backend               the backend's base URL: OC_BACKEND from js/config.js, or the override below. '' for none
     OC.load(path, { headers })  GET one of the backend's public reads, e.g. OC.load('/public/events'): a Promise of its
                              JSON. It fails when there is no backend, it can't be reached, it answers anything but 2xx,
                              or it hasn't answered in full within 10 seconds. A path is asked for once per page load:
                              every later call, during the request or after, shares its answer (or its failure), and
                              each caller gets a whole copy of its own, free to sort, trim or rework. `headers` (none
                              unless given) for the one read that isn't public: a Special night previewed (#50)
     OC.fill(box, path, render)  show a part of the page from the backend, with its loading and "unavailable" states
                              (see "content from the backend" below). Several parts that need the same path each call it
                              with their own box and render(): one request fills them all, e.g. the venue settings
                                OC.fill(header, '/public/venue-settings', v => …);
                                OC.fill(footer, '/public/venue-settings', v => …);
     OC.euros(cents)          Money (whole cents, as the backend sends it) written for the current language:
                              1500 → '15 €' / '€15', 1250 → '12,50 €' / '€12.50'; null (unconfirmed) → '—'
     OC.node({ tag, className, text })  a new element, its class ('' for none) and its text (none unless given)
     OC.freeId(wanted)        `wanted`, or '' (none) when an element on the page has that id already: no id twice
     OC.specialNight()        menu page (#49): a Promise of { night, preview }: the Special night that's on, as
                              GET /public/special-night answers it, or null (none on, no backend, the read failed or
                              timed out), and preview false. Never rejects. The one place the night comes from. At
                              ?preview=<id>, with the admin panel's Session, the night previewed instead, and preview
                              true (#50; see "the Special night that's on" below); OC.specialNight({ preview: false })
                              is always the one guests see
     OC.nightShown()          menu page (#49): a Promise, true once that night is drawn in place of the regular menu (or
                              above it, #59), false when none is on or it couldn't be drawn. Never rejects
     OC.unlessNight(draw)     menu page (#49): draw() once that is known, only when no night is shown. Every part of the
                              regular menu draws through it (see "the Special night that's on" below)
     OC.showSpecialNight(night)  menu page (#49, [#49 special night]): draw `night`, as GET /public/special-night
                              answers one, in place of the regular menu: a promise, done once it is drawn (with the
                              regular menu under the night's own, #59, once that is ready too), which fails, changing
                              nothing, when it can't
     OC.menuRows({ items, className }), OC.menuChip({ id, name })  menu page ([#40 categories]): a list of the menu's
                              rows ({ name, note, price } each), in a div of that class; a chip of the category bar,
                              `name` leading to #id
     OC.showMenuCocktails({ signatureCocktails, classicCocktails, filter })  menu page ([#41 cocktails]): the cocktails'
                              two sections drawn with these, the signature ones as cards, the classic ones as rows;
                              `filter` false for a Special night's, which has no base-spirit filter, and for the
                              regular menu's when no base spirit has a chip to show (#58: the chips are made there
                              from GET /public/base-spirits)
     OC.baseSpirits()         menu page ([#41 cocktails], #59): a Promise of the base spirits the Admin keeps, as
                              GET /public/base-spirits answers them, or [] when they can't be had (then no filter).
                              Never rejects
     OC.menuCocktailsIn({ section, classicsSection, idFor })  menu page ([#41 cocktails], #59): the same drawing for a
                              copy of those two sections: { show, showWithFilter }, show() as OC.showMenuCocktails,
                              showWithFilter({ cocktails, bases }) the regular menu's (every cocktail, the filter's
                              chips for `bases`), true when it drew any; `idFor(slug)` gives each card its id, or ''
                              for none
     OC.showMenuCategories({ shotsBox, spiritsBox, menu, idFor })  menu page ([#40 categories], #59): the shots and the
                              spirits drawn in a copy of their two sections, `menu` as GET /public/categories answers,
                              no chip in the category bar. A copy with nothing to show is hidden; true when either has
                              something
     OC.cocktailFilter({ section, classicsSection })  menu page ([#12 cocktails], #59): the base-spirit filter working in
                              those two sections alone (as OC.menuCocktailsIn takes them): its chips, cards and rows
     OC.regularMenuPart(regular)  menu page ([#59 regular menu]): the regular menu under a Special night's own, given its
                              menu's `regular`: a promise of its maker, ({ idFor }) => { section, chip } | null, which
                              [#49 special night] calls as it draws the night
   Content that arrives after start-up needs nothing more: the language switch and the category bar look up the page's
   parts afresh (accordions, cards, chips) whenever they use them, and redo their work on 'oc:filled' (below). The
   base-spirit filter, whose chips come from the backend (#58), looks them up afresh at each pick. A link straight to
   a category (#whisky) opens its accordion once it has arrived.
   Two events on window say what has arrived:
     'oc:filled'   a part of the page is filled from the backend, or marked unavailable (OC.fill, below)
     'oc:hours'    OC.hours and OC.happyHour are set from the venue settings ([#39 venue]); the week of hours
                  ([#11 hours]) is drawn then

   Clock override (tests and demos): the time is read as Sofia local time and frozen.
     ?now=2026-11-20T01:30        in the page URL
     window.OC_NOW = '2026-11-20T01:30'   in an inline script that runs before this file
   OC.clock tells which one is in use: 'live' | 'override'.

   Backend override (tests): window.OC_API = 'http://127.0.0.1:5123', set before this file runs, replaces the address
   in js/config.js ('' for none). Never a URL parameter, so nobody can point the live site at another backend.

   Status elements: any element with [data-oc-status], empty in the HTML (the hours come from the backend). Only the
   header's carries role="status": one live region per page, so a screen reader hears a change once, not from every
   copy of the line; the others (hero slate, visit) are plain text filled the same way.
   Once the hours are in, and then every minute, this script fills it with the open-now line:
     <i class="v2-dot"></i><b>Open now</b> <span class="det">until 03:00</span>
   and sets data-state="open|soon|closed" on the element (CSS colours the dot from it). The space between <b> and
   <span> is for screen readers (it collapses inside the inline-flex line). Content only changes when the status
   text changes, so screen readers hear it once, not every minute. As in the header:
     <p class="v2-now in-hdr" role="status" data-oc-status></p>

   Per-ticket code goes in the regions at the end of this file. Keep each region's code inside its own block { … }
   so names never collide, and edit only inside your own markers. */
(() => {
'use strict';

const OC = window.OC = window.OC || {};

/* ---------- language ---------- */
OC.lang = (document.documentElement.lang || 'bg').slice(0, 2) === 'en' ? 'en' : 'bg';
OC.t = o => (o && typeof o === 'object' && 'bg' in o) ? o[OC.lang] : o;
OC.reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- opening hours and happy hour, Sofia time: the venue settings' ----------
   [#39 venue] sets both from the venue settings, fills the open-now lines and sends 'oc:hours'. Until then, and when
   the venue settings can't be had, they are null, and the open-now lines stay empty. */
OC.hours = null;
OC.happyHour = null;
OC.dayNames = {
  bg: ['Неделя', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};
// "opens on Friday": Bulgarian says "във" before a word that starts with "в"
const ON_DAY_BG = ['в неделя', 'в понеделник', 'във вторник', 'в сряда', 'в четвъртък', 'в петък', 'в събота'];
const toMin = OC.toMin = s => +s.slice(0, 2) * 60 + +s.slice(3);
OC.hoursFor = d => (OC.hours || []).find(h => h.d === d);

/* ---------- the clock: live Sofia time, or a frozen override ---------- */
const parseNow = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return { d: new Date(Date.UTC(y, mo - 1, d)).getUTCDay(), m: h * 60 + mi };
};
const override = parseNow(new URLSearchParams(location.search).get('now')) || parseNow(window.OC_NOW);
OC.clock = override ? 'override' : 'live';
OC.sofiaNow = () => {
  if (override) return { ...override };
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { d: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), m: (+p.hour % 24) * 60 + +p.minute };
};

/* before the previous night's close, "today" is still that night (site.js hoursTable / site-v2.js week) */
OC.nightOf = (now = OC.sofiaNow()) => {
  const yest = OC.hoursFor((now.d + 6) % 7);
  return yest && toMin(yest.close) <= toMin(yest.open) && now.m < toMin(yest.close) ? (now.d + 6) % 7 : now.d;
};

/* ---------- open-now status: lifted from the prototype (design-system/site.js, OC.status) ----------
   One addition (#24): during the happy hour, on the evening's own night, the open line reads "Happy hour −50% · until
   20:00" instead of "Open now · until …". The state stays 'open' (same dot); the closing time comes back when it ends.
   And one for closed days (#39): closed, it names the next day the bar opens ("opens Friday at 18:00").
   Null while the hours aren't known. */
const opensNext = now => {
  const L = OC.lang === 'bg', today = OC.hoursFor(now.d);
  if (today && now.m < toMin(today.open)) return L ? `отваря днес в ${today.open}` : `opens today at ${today.open}`;
  for (let k = 1; k <= 7; k++) {
    const d = (now.d + k) % 7, h = OC.hoursFor(d);
    if (!h) continue;
    if (k === 1) return L ? `отваря утре в ${h.open}` : `opens tomorrow at ${h.open}`;
    return L ? `отваря ${ON_DAY_BG[d]} в ${h.open}` : `opens ${OC.dayNames.en[d]} at ${h.open}`;
  }
  return '';   // closed all week
};
OC.status = (now = OC.sofiaNow()) => {
  if (!OC.hours) return null;
  const L = OC.lang === 'bg';
  const today = OC.hoursFor(now.d), yest = OC.hoursFor((now.d + 6) % 7);
  let until = null;
  if (yest && toMin(yest.close) <= toMin(yest.open) && now.m < toMin(yest.close)) until = { at: yest.close, left: toMin(yest.close) - now.m };
  else if (today && now.m >= toMin(today.open)) {
    const c = toMin(today.close), end = c <= toMin(today.open) ? c + 1440 : c;
    if (now.m < end) until = { at: today.close, left: end - now.m };
  }
  if (until && until.left <= 45) return { state: 'soon', label: L ? 'Затваря скоро' : 'Closing soon', detail: L ? `в ${until.at}` : `at ${until.at}` };
  const hh = OC.happyHour;
  if (until && today && now.m >= toMin(today.open) && now.m >= toMin(hh.from) && now.m < toMin(hh.to)) {
    return { state: 'open', happy: true, label: `Happy hour −${hh.off}%`, detail: L ? `до ${hh.to}` : `until ${hh.to}` };
  }
  if (until) return { state: 'open', label: L ? 'Отворено' : 'Open now', detail: L ? `до ${until.at}` : `until ${until.at}` };
  return { state: 'closed', label: L ? 'Затворено' : 'Closed', detail: opensNext(now) };
};

/* ---------- status elements ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
OC.renderStatus = (el, s = OC.status()) => {
  if (!s) return;   // the hours aren't known (yet)
  /* the happy-hour label: "Happy hour" is English on the BG pages too; a screen reader hears "−50%" as a discount */
  const label = s.happy
    ? `<span lang="en">Happy hour</span> −${OC.happyHour.off}%<span class="vh"> ${OC.t({ bg: 'отстъпка', en: 'off' })}</span>`
    : esc(s.label);
  const html = `<i class="v2-dot" aria-hidden="true"></i><b>${label}</b> <span class="det">${esc(s.detail)}</span>`;
  if (el.dataset.state === s.state && el.innerHTML === html) return;
  el.dataset.state = s.state;
  el.innerHTML = html;
};
OC.renderAllStatus = () => {
  const s = OC.status();
  if (s) document.querySelectorAll('[data-oc-status]').forEach(el => OC.renderStatus(el, s));
};
OC.renderAllStatus();
if (!override) setInterval(OC.renderAllStatus, 60 * 1000);

/* ---------- content from the backend ----------
   What changes at the bar lives in the backend, the one source of truth, and is fetched as the page loads. A part of
   the page shown from it is filled by OC.fill(box, path, render): it loads `path`, hands the JSON to render(), which
   fills the part's own elements, and marks `box` (the section the part belongs to) with how it went:
     while loading   aria-busy="true", and nothing new on screen: no spinner, no placeholder
     then            data-oc-state="ready", or "unavailable" when the load (10 seconds at most) or render() failed
   Each part's elements stay hidden in the HTML until render() has something to put in them. What it puts there
   pushes the page below it down (the gig list's up to three rows): a known limit, since room kept for them would
   leave a gap, or close with the opposite jump, whenever there is nothing to show. Chromium and Firefox keep what the
   visitor is reading in place (scroll anchoring); WebKit doesn't, and a link to a part of a page holds its place in
   every browser (below). In the "unavailable"
   state the box's .v2-unavail note shows (CSS): it says the content isn't available and gives the reservation phone,
   the one data value the HTML keeps on purpose, so a guest can always reach the bar. It shows without JS too (the
   <noscript> style in each page's head):
     <p class="v2-lede v2-unavail">Програмата не е достъпна в момента. Маса запазваш на <a href="tel:+359899666633">…</a>.</p>
   Once the box is marked, OC.fill sends an 'oc:filled' event on window: what sits below may have moved, and new parts
   may be there (the link to a part of a page, the language switch and the category bar listen for it). */
// The admin panel's admin.js copies the address and LOAD_LIMIT, as it loads no other script: keep them in step.
// (a slash typed at the end of the address would double the one each path starts with)
OC.backend = (typeof window.OC_API === 'string' ? window.OC_API : window.OC_BACKEND || '').replace(/\/+$/, '');
// a backend that takes the request and then hangs must not leave the part waiting for good
const LOAD_LIMIT = 10 * 1000;
// `headers` for the one read that isn't public: a Special night previewed, with the Admin's Session (#50)
const fetchText = (path, headers = {}) => {
  if (!OC.backend) return Promise.reject(new Error('no backend address in js/config.js'));
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), LOAD_LIMIT);
  return fetch(OC.backend + path, { headers, signal: stop.signal }).then(res => {
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    return res.text();
  }).finally(() => clearTimeout(timer));
};
// One request per path per page load, however many parts need it, whenever they ask; a failed one isn't sent again.
// Each caller gets its own copy of the JSON, so a render that sorts or trims what it got changes nothing for another.
// `headers` go with the first request for a path, the only one sent
const requestsByPath = new Map();
OC.load = (path, { headers } = {}) => {
  if (!requestsByPath.has(path)) requestsByPath.set(path, fetchText(path, headers));
  return requestsByPath.get(path).then(JSON.parse);
};
OC.fill = (box, path, render) => {
  box.setAttribute('aria-busy', 'true');
  return OC.load(path).then(render).then(() => 'ready', () => 'unavailable').then(state => {
    box.dataset.ocState = state;
    box.removeAttribute('aria-busy');
    dispatchEvent(new Event('oc:filled'));   // heard below: a link to a part of a page, the language switch, the catbar
  });
};
/* ---------- the Special night that's on (#49): the menu page asks before it draws its menu ----------
   While an Admin has a Special night on, the menu page shows it in place of the regular menu ([#49 special night]).
   OC.specialNight() is where the night comes from: GET /public/special-night (one request a page load, as every
   OC.load), resolved to { night, preview: false }, the night being null when none is on, the read failed or took over
   10 seconds, or there is no backend address (then nothing is asked). It never rejects. Only the menu page asks
   (anywhere else the night is null at once), and it asks here, as this script starts, beside the menu's own reads, not
   after them.
   Once the answer is in (always after this whole script has run: it is a promise), a night is drawn by
   OC.showSpecialNight ([#49 special night]), which makes all of it before it puts any of it on the page; a night that
   shows the regular menu under its own (#59, [#59 regular menu]) is drawn once the base spirits are in too, for that
   menu's filter. Then, and only then, the menu gets its data-oc-menu: 'night', or 'regular' when none is on, or when
   it couldn't be drawn (the drawing failed, or that block never ran): whatever goes wrong, the page shows the
   regular menu, as it would have.
   OC.nightShown() is that outcome, true while a night is shown; every part of the regular menu draws through
   OC.unlessNight(draw), so none of it is drawn while a night is shown, and all of it when none is.
   Until data-oc-menu is set, the regular menu's own words (its title, the chips, the headings) are on the page but
   unseen (css/styles.css, [#49 special night]): the regular menu never flashes before a night, and nothing moves when it
   shows. The trade-off is a slow backend: it keeps them unseen until it answers, 10 seconds at most (LOAD_LIMIT), and
   moves nothing. The answer is waited for here, in the shared part, so a region that throws can't leave them unseen;
   and if this script never runs, the CSS shows them after 15 seconds all the same.
   A night previewed (#50): the admin panel's «Преглед» opens the menu page at ?preview=<id> in a new tab of its own,
   which gets a copy of the panel's sessionStorage, the Session among it (and then lets go of the panel's tab:
   window.opener). With a Session, the night comes from the admin's preview read, GET /admin/special-nights/<id>/preview
   (any night, on or off, in the shape of the public read), and goes through all of the above as the night that's on
   would. The public read is asked for at the same time, not after it, so a slow backend still keeps the page waiting
   10 seconds at most. Without a Session, or when the backend refuses it, has no such night or doesn't answer, or when
   the night previewed can't be drawn, `preview` is ignored: the page shows what guests see, as ever. Once the night
   previewed is drawn, a bar right under the header says it is a preview, the page asks search engines not to index it,
   and the language switch keeps the preview (below). Previewing only reads: which night is on stays as it is. */
const SPECIAL_NIGHT = '/public/special-night';
const menuBody = document.querySelector('.v2-v1menu');   // the menu page's menu: no other page has one
// where the admin panel keeps the Session: admin.js's TOKEN_KEY, copied because the panel doesn't load this file.
// Keep the two in step
const TOKEN_KEY = 'oc-admin-token';
const previewId = (menuBody && new URLSearchParams(location.search).get('preview')) || '';
// the tab has its copy of the Session: it needs nothing more of the panel's tab, so it holds no handle on it
if (previewId) try { window.opener = null; } catch (_) { /* a browser that won't: the handle stays, unused */ }
const adminSession = () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; } };
// the Session to preview the night with: '' when no preview is asked for or there's no backend or Session to ask with
const previewSession = previewId && OC.backend ? adminSession() : '';
// a night's read on the menu page: the night, or null when it can't be had (or nothing is to be asked). Never rejects
const nightRead = (path, options) => (menuBody && OC.backend ? OC.load(path, options).catch(() => null) : Promise.resolve(null));
OC.specialNight = ({ preview = true } = {}) => {
  // asked for at once, beside a preview: should the preview fail, the answer is already on its way
  const guestsSee = nightRead(SPECIAL_NIGHT).then(night => ({ night, preview: false }));
  if (!preview || !previewSession) return guestsSee;
  return nightRead(`/admin/special-nights/${encodeURIComponent(previewId)}/preview`, { headers: { Authorization: `Bearer ${previewSession}` } })
    .then(night => (night ? { night, preview: true } : guestsSee));
};
// set once the night previewed is drawn: the language switch keeps the preview (below)
let previewing = false;
/** The bar over the night previewed, right under the header, and the page kept out of search engines. */
const markPreview = () => {
  previewing = true;
  const words = OC.node({ tag: 'p', className: 'inner' });
  words.append(OC.node({ tag: 'b', text: OC.t({ bg: 'Преглед', en: 'Preview' }) }), OC.t({ bg: ' — гостите не виждат това', en: ' — guests don’t see this' }));
  const bar = OC.node({ tag: 'div', className: 'night-preview' });
  bar.setAttribute('role', 'status');
  bar.append(words);
  menuBody.prepend(bar);
  const robots = OC.node({ tag: 'meta' });
  Object.assign(robots, { name: 'robots', content: 'noindex' });
  document.head.append(robots);
};
// draws the night, if one is on, in place of the regular menu (or above it, #59): a promise, true once it is
// drawn. A drawing that fails leaves the page as it was, for the regular menu
const drawNight = night => {
  if (!night || typeof OC.showSpecialNight !== 'function') return Promise.resolve(false);
  return new Promise(drawn => drawn(OC.showSpecialNight(night))).then(() => true, () => false);
};
// draws the night OC.specialNight() gave, if it can: { shown, preview }. A night previewed that can't be drawn gives
// way to the one guests see (#50)
const showFirst = ({ night, preview }) => drawNight(night).then(shown => {
  if (shown) return { shown, preview };
  return preview ? OC.specialNight({ preview: false }).then(showFirst) : { shown: false, preview: false };
});
let nightShown = null;
OC.nightShown = () => {
  if (!nightShown) {
    nightShown = OC.specialNight().then(showFirst).then(({ shown, preview }) => {
      if (menuBody) menuBody.dataset.ocMenu = shown ? 'night' : 'regular';
      // the night previewed, drawn: its bar. A bar that can't be made leaves the night shown
      if (shown && preview) try { markPreview(); } catch (_) { /* the night without its bar */ }
      if (shown) dispatchEvent(new Event('oc:filled'));   // a part of the page, filled from the backend (below)
      return shown;
    });
  }
  return nightShown;
};
OC.unlessNight = draw => OC.nightShown().then(shown => (shown ? undefined : draw()));
if (menuBody) OC.nightShown();
// The admin panel's euros() writes amounts the way the Bulgarian pages do: keep the two in step. Null is the one
// difference: the panel shows it its own way where it comes up (an empty price box, «свободен вход»), never as '—'
OC.euros = cents => {
  if (cents === null) return '—';   // a price the bar hasn't confirmed: a dash where the price goes, never a guess
  const n = cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);
  return OC.lang === 'bg' ? `${n.replace('.', ',')} €` : `€${n}`;
};
// a new element, for the parts drawn from the backend: its class ('' for none) and its text (none unless given)
OC.node = ({ tag, className = '', text }) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};
// for the parts drawn from the backend, whose ids are slugs: a slug may be an id the page has already
OC.freeId = wanted => (document.getElementById(wanted) ? '' : wanted);

/* ---------- a link to a part of a page lands on it, and stays there ----------
   The browser jumps to #part as soon as it can, which can be before the web fonts arrive, the open-now lines are
   filled, the menu filter appears and the content from the backend lands (that one can take seconds); each of those
   moves what sits above. Chromium and Firefox keep the part in place (scroll anchoring); WebKit doesn't, and it may
   also make its jump late, after the page has loaded, from a stale layout. So until the visitor scrolls, presses a key
   or touches the page, and for two seconds after the page has loaded or content from the backend has landed, the part
   is brought back to its place whenever the fonts land, the page loads, content lands or the page is scrolled by
   anything else. (When it is already in place this does nothing.) */
if (location.hash.length > 1) {
  const hash = location.hash;
  let moved = false, until = Infinity, queued = false;
  const mark = () => { moved = true; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, mark, { once: true, passive: true }));
  const settle = () => {
    queued = false;
    if (moved || location.hash !== hash || performance.now() > until) return;
    let el = null;
    try { el = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (_) { /* a malformed hash */ }
    if (!el || !el.getClientRects().length) return;
    // where it should be: just under the bars (its scroll-margin), measured now (WebKit's own scrollIntoView can use a
    // layout from before the menu filter appeared)
    const off = el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
    if (Math.abs(off) > 1) scrollTo(scrollX, scrollY + off);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(settle); } };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(queue);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', queue);   // each face as it lands
  }
  addEventListener('load', () => { until = performance.now() + 2000; queue(); });
  // OC.fill: landing before the page has loaded changes nothing to the window; after, it gives two more seconds
  addEventListener('oc:filled', () => { until = Math.max(until, performance.now() + 2000); queue(); });
  addEventListener('scroll', queue, { passive: true });
}

/* ---------- the language switch keeps your place ----------
   The BG / EN links go to the top of the other page (that is all they do without script). Here they also carry the id
   of the part of the page you are reading: the last section, open accordion or cocktail card whose top has passed a
   third of the way down the screen. The ids are the same in both languages, so the other page opens at the same part.
   At the very top of the page the link stays as it is. The parts are looked up afresh each time, so accordions and
   cards that arrive from the backend after start-up count as well. While a Special night is previewed (#50), they
   carry the preview as well, so the other page shows the same night. */
{
  const others = [...document.querySelectorAll('.v2-lang a[hreflang]:not([aria-current])')];
  if (others.length) {
    const bare = others.map(a => a.getAttribute('href').split('#')[0]);
    const findSpots = () => document.querySelectorAll('main section[id], main details[id], main article[id]');
    let queued = false;
    const update = () => {
      queued = false;
      let id = '';
      if (scrollY > 0) {
        const line = innerHeight / 3;
        for (const el of findSpots()) {
          if (!el.getClientRects().length) continue;                       // hidden (a filtered-out card)
          if (el.tagName === 'DETAILS' && !el.open) continue;               // a folded accordion: keep its section
          if (el.getBoundingClientRect().top <= line) id = el.id;
        }
      }
      // a night previewed (#50): the other page previews it too
      const query = previewing ? `?preview=${encodeURIComponent(previewId)}` : '';
      others.forEach((a, i) => { a.setAttribute('href', bare[i] + query + (id ? '#' + encodeURIComponent(id) : '')); });
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    addEventListener('oc:filled', queue);   // content has landed: what is above the line may have changed
    document.addEventListener('toggle', queue, true);
    others.forEach(a => { a.addEventListener('focus', update); a.addEventListener('pointerdown', update); a.addEventListener('click', update); });
    update();
  }
}


/* =====================================================================================================================
   Per-ticket regions. Each ticket edits only between its own markers, inside its own block.
   ===================================================================================================================== */

// [#12 chrome] menu page only: anything the pinned header needs (e.g. measuring it for the category bar)
{
  // The CSS assumes the v2 header is 64px (--hdr-h) and the category bar 69px (--cat-h). Measure both and keep them
  // current, so the bar sticks exactly under the header and anchors clear both, whatever the width or font metrics.
  const hdr = document.querySelector('.v2-hdr.is-pinned');
  const room = hdr && hdr.closest('.v2');
  if (room) {
    const cat = document.querySelector('.catnav');
    const measure = () => {
      room.style.setProperty('--hdr-h', hdr.getBoundingClientRect().height + 'px');
      if (cat) room.style.setProperty('--cat-h', cat.getBoundingClientRect().height + 'px');
    };
    measure();
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(measure); ro.observe(hdr); if (cat) ro.observe(cat); }
    else addEventListener('resize', measure);
  }
}
// [/#12 chrome]

// [#9 hero] hero flicker-on (only under prefers-reduced-motion: no-preference)
{
  /* Nothing to do here: the flicker-on is pure CSS ([#9 hero] in css/styles.css, inside
     @media (prefers-reduced-motion:no-preference)), so it plays once as the page loads, with no flash of the lit sign
     before a script could start it, and never under reduced motion. The hero's open-now line is a [data-oc-status]
     element, filled by the shared status code above. */
}
// [/#9 hero]

// [#10 story]
{
}
// [/#10 story]

// [#10 carousel] featured-cocktail carousel (site-v2.js: feature / carousel)
// (#41 rewrote it for the cocktails from the backend: it starts once they are in, on oc:filled, and finds its glasses then)
{
  /* The drinks come from the backend ([#41 cocktails] puts in a glass and a slide per featured cocktail, the first
     carrying class "on"); it starts once they are in ('oc:filled'), and without them it never does (the controls stay
     hidden). Each glass holds for its data-dwell (prototype: 2.5s + 0.3s a word to read, never under 6s).
     It holds still under the mouse, while anything inside has focus, off screen, in a hidden tab and under reduced
     motion. Using ← → (buttons or arrow keys) stops it for good; Pause / Play brings it back (WCAG 2.2.2). */
  const feat = document.querySelector('.v2-feat');
  let started = false;
  const start = () => {
    if (started || !feat.querySelector('.v2-feat-slide')) return;
    started = true;
    const imgs = [...feat.querySelectorAll('.v2-feat-img')], slides = [...feat.querySelectorAll('.v2-feat-slide')], n = slides.length;
    const stack = feat.querySelector('.v2-feat-stack'), count = feat.querySelector('[data-v2-count]');
    const bar = feat.querySelector('.v2-car-bar i'), toggle = feat.querySelector('[data-v2-car="toggle"]');
    const pad = k => String(k).padStart(2, '0');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const st = { i: 0, playing: !reduce.matches, hold: false, seen: !('IntersectionObserver' in window) };
    let timer = 0;
    const show = k => {
      st.i = (k + n) % n;
      imgs.forEach((el, j) => el.classList.toggle('on', j === st.i));
      slides.forEach((el, j) => { el.classList.toggle('on', j === st.i); if (j === st.i) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true'); });
      count.textContent = pad(st.i + 1);
    };
    const run = () => {
      clearTimeout(timer);
      const live = st.playing && !st.hold && st.seen && !document.hidden;
      feat.dataset.playing = String(live);
      bar.style.animation = 'none';
      if (!live) return;
      const ms = +imgs[st.i].dataset.dwell || 6000;
      void bar.offsetWidth; bar.style.animation = `v2-fill ${ms}ms linear`;
      timer = setTimeout(() => { show(st.i + 1); run(); }, ms);
    };
    const setPlaying = on => {
      st.playing = on;
      toggle.textContent = on ? toggle.dataset.pause : toggle.dataset.play;
      stack.setAttribute('aria-live', on ? 'off' : 'polite');   /* announce only what the visitor asked for */
      run();
    };
    const step = d => { setPlaying(false); show(st.i + d); };

    feat.querySelector('.v2-car').hidden = false;
    feat.addEventListener('click', e => {
      const b = e.target.closest('[data-v2-car]'); if (!b) return;
      if (b.dataset.v2Car === 'toggle') setPlaying(!st.playing); else step(b.dataset.v2Car === 'next' ? 1 : -1);
    });
    feat.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } });
    feat.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { st.hold = true; run(); } });
    feat.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { st.hold = false; run(); } });
    feat.addEventListener('focusin', () => { st.hold = true; run(); });
    feat.addEventListener('focusout', e => { if (!feat.contains(e.relatedTarget)) { st.hold = false; run(); } });
    /* on a touch screen the glass is a swipe target */
    let x0 = null;
    const imgsBox = feat.querySelector('.v2-feat-imgs');
    imgsBox.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
    imgsBox.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); });
    imgsBox.addEventListener('pointercancel', () => { x0 = null; });
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener('change', e => { if (e.matches) setPlaying(false); });
    if (!st.seen) new IntersectionObserver(([en]) => { st.seen = en.isIntersecting; run(); }, { threshold: .35 }).observe(feat);
    setPlaying(st.playing);
  };
  if (feat) addEventListener('oc:filled', start);
}
// [/#10 carousel]

// [#10 index] cocktail index: point or focus a row → preview + lit name (site-v2.js: index / pick)
// (#41 rewrote it for the rows and glasses from the backend: they are looked up as they are used)
{
  /* Pointing at a row, or focusing its name (a link to that drink's card on the menu), makes it the current one: from
     860px its name lights in the drink's colour (CSS, the name only) and the sticky glass beside the list swaps to it.
     The rows and the glasses come from the backend ([#41 cocktails]), so they are looked up as they are used; a glass
     may be a photo or its stand-in. */
  const box = document.querySelector('.v2-idx');
  if (box) {
    const prev = box.querySelector('.v2-prev');
    const pick = row => {
      if (row.classList.contains('on')) return;
      box.querySelectorAll('.v2-row').forEach(r => r.classList.toggle('on', r === row));
      prev.querySelectorAll('[data-v2-img]').forEach(glass => glass.classList.toggle('on', glass.dataset.v2Img === row.dataset.v2Pick));
      prev.style.setProperty('--drink', row.style.getPropertyValue('--drink'));
    };
    box.addEventListener('pointerover', e => { const r = e.target.closest('.v2-row'); if (r) pick(r); });
    box.addEventListener('focusin', e => { const r = e.target.closest('.v2-row'); if (r) pick(r); });
  }
}
// [/#10 index]

// [#11 music]
{
}
// [/#11 music]

// [#34 gig list] the Saturday gig list: the upcoming Events, from the backend
{
  /* GET /public/events answers at most three upcoming Events, soonest first: [{ date: 'YYYY-MM-DD', title: { bg, en },
     entryFee: cents | null }]. Each becomes a row of the bill: the date as DD.MM, the title, and the entry fee when
     there is one (null is free entry, which shows no fee). The date is cut from the text, never read through Date:
     that would place it in the visitor's own time zone and could show the day before. With nothing upcoming the list
     stays hidden; the lede and the Instagram line still say where the programme is announced. */
  const list = document.querySelector('[data-oc-gigs]');
  if (list) {
    const cell = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const row = ({ date, title, entryFee }) => {
      const day = cell('time', 'd tnum', `${date.slice(8, 10)}.${date.slice(5, 7)}`);
      day.dateTime = date;
      const li = document.createElement('li');
      li.append(day, cell('span', 'n', OC.t(title)));
      if (entryFee !== null) li.append(cell('span', 'f tnum', OC.t({ bg: `вход ${OC.euros(entryFee)}`, en: `entry ${OC.euros(entryFee)}` })));
      return li;
    };
    OC.fill(list.closest('section'), '/public/events', events => {
      list.replaceChildren(...events.map(row));
      list.hidden = events.length === 0;
    });
  }
}
// [/#34 gig list]

// [#11 events] copy-to-clipboard on the events contacts
{
  /* The copy buttons ship hidden: without script (or without any way to copy) the contacts are plain tel:/mailto:
     links. Here they show at once, so the room they take is there from the start; each stands on its contact's line,
     a [data-oc-spot] that stays unseen until the venue settings are in ([#39 venue] gives each button its data-copy).
     The result is said once in the role="status" line under the contacts, and shown there for a few seconds. */
  const status = document.querySelector('[data-copy-status]');
  const buttons = document.querySelectorAll('button[data-oc-copy]');
  const asyncCopy = !!(navigator.clipboard && navigator.clipboard.writeText);
  const legacyCopy = v => {
    const ta = document.createElement('textarea');
    ta.value = v; ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  };
  const canLegacy = (() => { try { return document.queryCommandSupported('copy'); } catch (_) { return false; } })();
  if (status && buttons.length && (asyncCopy || canLegacy)) {
    let clear;
    const say = msg => {
      clearTimeout(clear);
      status.textContent = '';   /* empty first, so the same message twice is announced twice */
      setTimeout(() => { status.textContent = msg; clear = setTimeout(() => { status.textContent = ''; }, 6000); }, 50);
    };
    const copy = v => (asyncCopy ? navigator.clipboard.writeText(v) : Promise.reject(new Error('no async clipboard')))
      .catch(() => { if (!legacyCopy(v)) throw new Error('copy failed'); });
    buttons.forEach(b => {
      b.hidden = false;
      b.addEventListener('click', () => {
        const v = b.dataset.copy;
        copy(v).then(
          () => say(OC.t({ bg: `Копирано: ${v}`, en: `Copied: ${v}` })),
          () => say(OC.t({ bg: 'Не се копира. Маркирай текста и го копирай ръчно.', en: 'Couldn’t copy. Select the text and copy it yourself.' }))
        ).then(() => { if (document.activeElement !== b) b.focus(); });
      });
    });
  }
}
// [/#11 events]

// [#11 hours] the week of opening hours as a picture, from the venue settings; tonight's row and the now-line
{
  /* In the HTML each weekday is a row, its name and an empty bar. Once the hours are in (OC.hours, from the venue
     settings: 'oc:hours') the bars are drawn on one axis, from the earliest opening to the latest close, in whole hours (18:00 →
     03:00 for the bar's usual week): each night's fill runs from its opening to its close, past midnight on a late
     night, with its hours written on it; a closed day reads "Closed". The axis is labelled every three hours and at its
     end, the happy hour is hatched where it falls on each open night, and the line under the week names the nights
     that run past midnight, grouped by when they close ("Петък и събота до 03:00.").
     Then the night it is now (after midnight on a late night that is still the previous day) gets the brass bar and
     aria-current="date", and while the bar is open an ivory line shows where in the night we are. The open-now line
     beside the heading is [data-oc-status] (above). */
  const wrap = document.querySelector('#visit .v2-week-wrap');
  if (wrap) {
    const rows = [...wrap.querySelectorAll('tr[data-day]')];
    const summary = wrap.nextElementSibling;
    const nowTitle = OC.t({ bg: 'сега', en: 'now' });
    // the share of the axis as CSS: 0.61111 → '61.111%'
    const pct = x => `${+(x * 100).toFixed(3)}%`;
    const clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    let axis = null;   // { start, span } in minutes after the evening's midnight, once drawn

    // the nights the bar opens, in minutes after their evening's midnight: a close past midnight is 1440 + it
    const nightsOf = hours => hours.map(({ d, open, close }) => {
      const o = toMin(open), c = toMin(close);
      return { d, open, close, from: o, to: c <= o ? c + 1440 : c };
    });

    // "Четвъртък до 02:00. Петък и събота до 03:00." / "Thursdays until 02:00. Fridays and Saturdays until 03:00."
    const lateNights = nights => {
      const groups = new Map();   // close → weekdays, in the week's order (Monday first)
      rows.forEach(tr => {
        const d = +tr.dataset.day, n = nights.find(x => x.d === d);
        if (n && n.to > 1440) groups.set(n.close, [...(groups.get(n.close) || []), d]);
      });
      const and = OC.t({ bg: ' и ', en: ' and ' });
      const list = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}` : names[0]);
      return [...groups].map(([close, days]) => (OC.lang === 'bg'
        ? `${list(days.map((d, i) => (i ? OC.dayNames.bg[d].toLowerCase() : OC.dayNames.bg[d])))} до ${close}.`
        : `${list(days.map(d => `${OC.dayNames.en[d]}s`))} until ${close}.`)).join(' ');
    };

    const draw = () => {
      const nights = nightsOf(OC.hours), hh = OC.happyHour;
      if (nights.length) {
        const start = Math.floor(Math.min(...nights.map(n => n.from)) / 60) * 60;
        const end = Math.ceil(Math.max(...nights.map(n => n.to)) / 60) * 60;
        axis = { start, span: end - start };
        wrap.style.setProperty('--hours', String(axis.span / 60));
        // every three hours, and the end; a label closer than an hour and a half to the end would crowd it
        const marks = [];
        for (let m = start; m < end - 90; m += 180) marks.push(m);
        marks.push(end);
        wrap.querySelector('.v2-axis').replaceChildren(...marks.map(m => {
          const label = Object.assign(document.createElement('span'), { textContent: clock(m) });
          label.style.left = pct((m - start) / axis.span);
          return label;
        }));
      }
      rows.forEach(tr => {
        const n = nights.find(x => x.d === +tr.dataset.day), bar = tr.querySelector('.v2-bar');
        const hours = Object.assign(document.createElement('span'), { className: 'tnum' });
        bar.classList.toggle('is-closed', !n);
        if (!n) {
          hours.textContent = OC.t({ bg: 'Затворено', en: 'Closed' });
          bar.replaceChildren(hours);
          return;
        }
        hours.textContent = `${n.open} – ${n.close}`;
        bar.replaceChildren(document.createElement('i'), hours);
        bar.style.setProperty('--a', pct((n.from - axis.start) / axis.span));
        bar.style.setProperty('--w', pct((n.to - n.from) / axis.span));
        // the happy hour, within the night's own hours
        const a = Math.max(toMin(hh.from), n.from), b = Math.min(toMin(hh.to), n.to);
        bar.style.setProperty('--ha', pct(b > a ? (a - axis.start) / axis.span : 0));
        bar.style.setProperty('--hw', pct(b > a ? (b - a) / axis.span : 0));
      });
      summary.textContent = lateNights(nights);
    };

    const mark = () => {
      const now = OC.sofiaNow(), status = OC.status(now);
      if (!status) return;
      const night = OC.nightOf(now), open = status.state !== 'closed';
      rows.forEach(tr => {
        const on = +tr.dataset.day === night;
        tr.classList.toggle('today', on);
        if (on) tr.setAttribute('aria-current', 'date'); else tr.removeAttribute('aria-current');
        const bar = tr.querySelector('.v2-bar');
        let line = bar.querySelector('.v2-nowline');
        if (on && open && axis) {
          const m = night === now.d ? now.m : now.m + 1440;
          if (!line) {
            line = document.createElement('em');
            line.className = 'v2-nowline'; line.title = nowTitle; line.setAttribute('aria-hidden', 'true');
            bar.appendChild(line);
          }
          line.style.setProperty('--x', pct(Math.max(0, Math.min(1, (m - axis.start) / axis.span))));
        } else if (line) line.remove();
      });
    };
    addEventListener('oc:hours', () => { draw(); mark(); });
    if (OC.clock === 'live') setInterval(mark, 60 * 1000);
  }
}
// [/#11 hours]

// [#11 visit]
{
}
// [/#11 visit]

// [#12 menu-head]
{
}
// [/#12 menu-head]

// [#12 catbar] the category bar follows the scroll
// (#44 added the re-scan for content that arrives after start-up: findLinks(), awaited, and the oc:filled listener)
// (#40 added `current = null` in that listener: when content lands, the marked chip is centred again)
// (#45 added the classic cocktails' chip, hidden while their section is: findLinks() and spy() pass over a hidden one)
{
  const bar = document.querySelector('.catnav');
  const row = bar && bar.querySelector('nav');
  if (row) {
    // looked up afresh each time: chips for categories from the backend arrive after start-up, and the classic
    // cocktails' chip shows and hides with their section
    const findLinks = () => [...row.querySelectorAll('a[href^="#"]:not([hidden])')];
    const id = a => decodeURIComponent(a.hash.slice(1));
    // a category that is an accordion (<details>, #13) opens when you jump to it; one not on the page yet (it comes
    // from the backend) opens once it has arrived
    let awaited = '';
    const openTarget = name => {
      const el = name && document.getElementById(name);
      awaited = el ? '' : name;
      if (el && el.tagName === 'DETAILS') el.open = true;
    };
    row.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) openTarget(id(a)); });
    addEventListener('hashchange', () => openTarget(decodeURIComponent(location.hash.slice(1))));
    openTarget(decodeURIComponent(location.hash.slice(1)));

    // scroll-spy: the current category is the last one whose top has passed just under the bar
    let current = null, queued = false;
    const mark = a => {
      if (a === current) return;
      current = a;
      findLinks().forEach(x => { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
      // on a phone the row scrolls sideways: bring the marked chip to the middle
      if (a && row.scrollWidth > row.clientWidth) {
        const r = row.getBoundingClientRect(), c = a.getBoundingClientRect();
        row.scrollTo({ left: row.scrollLeft + c.left - r.left - (r.width - c.width) / 2, behavior: OC.reducedMotion() ? 'auto' : 'smooth' });
      }
    };
    const spy = () => {
      queued = false;
      const line = bar.getBoundingClientRect().bottom + 32;
      const all = findLinks();
      let on = null;
      for (const a of all) {
        const el = document.getElementById(id(a));
        // a section that is hidden has no place on the page, and is never the current one
        if (el && el.getClientRects().length && el.getBoundingClientRect().top <= line) on = a;
      }
      mark(on || all[0]);
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(spy); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    document.addEventListener('toggle', queue, true);   // an accordion opening moves everything below it
    // content from the backend has landed: the category awaited may be there now, and what sits where has moved. Chips
    // may have come too, and a row that now scrolls sideways brings the marked chip to the middle again
    addEventListener('oc:filled', () => { if (awaited) openTarget(awaited); current = null; queue(); });
    spy();
  }
}
// [/#12 catbar]

// [#12 cocktails] base-spirit filter
// (#41 rewrote it for the cards from the backend, and #45 for the classic cocktails' rows: one pick, both sections;
// #58 made the chips from the base spirits the Admin keeps; #59 made it OC.cocktailFilter, for the regular menu under a
// Special night's own too, which has a filter of its own)
{
  // The filter is hidden in the HTML (it can't work without script), and holds only «Всички»; [#41 cocktails] makes a
  // chip for each base spirit (#58) and shows it, with each chip's count, once the cocktails and the bases are in from
  // the backend, so the chips are looked up afresh at each pick. Here it works, on both sections (#45): the signature
  // cards and the classic cocktails' rows. A section the pick leaves with nothing hides until the pick changes: the
  // classics whole, with their chip in the category bar; the signature cocktails' heading and cards, but not the chips,
  // which stay to be picked again. OC.cocktailFilter({ section, classicsSection }) makes one work in those two sections:
  // the page's own, here, and the regular menu's under a Special night's own ([#59 regular menu], on its own copy of
  // the two sections, whose ids are its own by then: a classics chip in the category bar is found by its section's id,
  // and that copy has none)
  const wireFilter = ({ section, classicsSection }) => {
    const box = section.querySelector('[data-oc-filter]');
    const grid = section.querySelector('[data-oc-grid]');
    const classicsList = classicsSection && classicsSection.querySelector('[data-oc-classics]');
    const buttons = () => [...box.querySelectorAll('button[data-base]')];
    const sigHead = section.querySelector('.sec-h');
    const classicsChip = classicsSection && document.querySelector(`.catnav a[href="#${classicsSection.id}"]`);
    // a section's cocktails (cards or rows), each with its base spirit; whether one of them is showing
    const itemsIn = list => (list ? [...list.querySelectorAll('[data-base]')] : []);
    const anyShown = list => itemsIn(list).some(item => !item.hidden);
    const filter = b => {
      const k = b.dataset.base;
      buttons().forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      [...itemsIn(grid), ...itemsIn(classicsList)].forEach(item => { item.hidden = !(k === 'all' || item.dataset.base === k); });
      sigHead.hidden = grid.hidden = !anyShown(grid);
      if (classicsSection) classicsSection.hidden = !anyShown(classicsList);
      if (classicsChip) classicsChip.hidden = classicsSection.hidden;
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('button[data-base]');
      if (b) filter(b);
    });
    // a link to one drink's card (the home page's index links to #tarator …) never lands on a card the filter hides:
    // back to All, then to the card
    addEventListener('hashchange', () => {
      const card = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (card && card.hidden && grid.contains(card)) { filter(buttons().find(x => x.dataset.base === 'all')); card.scrollIntoView(); }
    });
  };
  OC.cocktailFilter = wireFilter;
  const grid = document.querySelector('[data-oc-grid]');
  const classicsList = document.querySelector('[data-oc-classics]');
  if (grid && document.querySelector('[data-oc-filter]')) {
    wireFilter({ section: grid.closest('section'), classicsSection: classicsList && classicsList.closest('section') });
  }
}
// [/#12 cocktails]

// [#13 shots]
{
}
// [/#13 shots]

// [#13 accordions]
{
  // Nothing to do: the accordions are native <details>/<summary>, built from the backend in [#40 categories], so they
  // open with a click, Enter or Space. Opening the one the category bar jumps to is done in [#12 catbar].
}
// [/#13 accordions]

// [#13 nx0]
{
}
// [/#13 nx0]

// [#39 venue] the venue settings (hours, happy hour, contacts) wherever the page shows them, from the backend
{
  /* GET /public/venue-settings answers the bar's details: weeklySchedule and happyHour (taken here as OC.hours and
     OC.happyHour, for the open-now status and [#11 hours]) and contacts { reservationPhone, generalEmail, eventsEmail,
     eventsPhone, address { bg, en }, mapsUrl, instagramHandle, facebookUrl }.
     Each part of the page that shows them is a box, [data-oc-venue], filled by OC.fill. Inside it each value goes where
     an attribute names it, the same name as the backend's where there is one:
       data-oc-text="…"   the text:  reservationPhone, generalEmail, eventsEmail, eventsPhone (as written);
                          address (whole), street, streetName and houseNumber (cut from it); instagram ("@handle");
                          facebook (the page's name: the link's path); discount ("−50%"); happyHour ("18:00–20:00")
       data-oc-href="…"   the link:  reservationPhone, eventsPhone (tel:), generalEmail, eventsEmail (mailto:), maps,
                          instagram (the profile), instagramMessage (a message to it), facebook
       data-oc-copy="…"   what a copy button copies: eventsEmail, eventsPhone
     A [data-oc-spot] (a link, a line, a row) keeps its place, empty, until the box is filled (CSS), so nothing moves
     when the details land; when they can't be had it stays empty, and the box's "unavailable" note gives the
     reservation phone.
     The address is written "<street>, <postcode> <city>" (the admin panel's hint says so): "ул. „Славянска“ 15, 1000
     София", "15 Slavyanska St, 1000 Sofia". The visit section's heading takes the street's name and number from it,
     without the "ул." or "St": "Славянска" / "15". */
  const PATH = '/public/venue-settings';
  // the week as the venue settings name its days, Monday first; d is the weekday's number, as in OC.hours (0 = Sunday)
  const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((key, i) => ({ key, d: (i + 1) % 7 }));

  /* The hours and the happy hour, for the open-now lines (above) and the week ([#11 hours]): weeklySchedule { monday:
     { opensAt, closesAt } or null on a closed day, … } and happyHour { from, to, discountPercent } become OC.hours (a
     closed day has no row) and OC.happyHour; then the open-now lines are filled and 'oc:hours' is sent */
  const takeHours = ({ weeklySchedule, happyHour }) => {
    OC.hours = WEEK.filter(({ key }) => weeklySchedule[key])
      .map(({ key, d }) => ({ d, open: weeklySchedule[key].opensAt, close: weeklySchedule[key].closesAt }));
    OC.happyHour = { from: happyHour.from, to: happyHour.to, off: happyHour.discountPercent };
    OC.renderAllStatus();
    dispatchEvent(new Event('oc:hours'));
  };
  OC.load(PATH).then(takeHours, () => { /* not to be had: the open-now lines stay empty, and each box says so */ });

  // words for the kind of street, left out of the heading: "ул.", "бул.", "St", "Blvd" …
  const STREET_KIND = /^(ул|улица|бул|булевард|пл|площад|st|str|street|blvd|boulevard|ave|avenue|rd|road|sq|square)\.?$/i;
  const placeOf = address => {
    const cut = address.lastIndexOf(', ');
    const street = cut < 0 ? address : address.slice(0, cut), rest = cut < 0 ? '' : address.slice(cut + 2);
    const [, postcode = '', city = rest] = /^(\d\S*)\s+(.+)$/.exec(rest) || [];
    const words = street.split(/\s+/);
    const houseNumber = words.find(w => /^\d/.test(w)) || '';
    const streetName = words.filter(w => w !== houseNumber && !STREET_KIND.test(w)).join(' ').replace(/[„“”"«»]/g, '') || street;
    return { street, postcode, city, streetName, houseNumber };
  };
  // "+359 899 666 633" → "tel:+359899666633"
  const tel = phone => `tel:${phone.replace(/[^\d+]/g, '')}`;
  // the Facebook page's name, from its link: "https://www.facebook.com/OscarClub.sf" → "OscarClub.sf". A link that
  // names no page that way (".../profile.php?id=…", ".../pages/…/123") reads "Facebook"
  const facebookName = link => {
    try {
      const name = new URL(link).pathname.replace(/^\/+|\/+$/g, '');
      return /^[\w.-]+$/.test(name) && !/\.php$/i.test(name) ? name : 'Facebook';
    } catch (_) { return 'Facebook'; }
  };
  /** Where each contact leads, by its name in data-oc-href. */
  const linksOf = ({ reservationPhone, generalEmail, eventsEmail, eventsPhone, mapsUrl, instagramHandle, facebookUrl }) => ({
    reservationPhone: tel(reservationPhone), eventsPhone: tel(eventsPhone),
    generalEmail: `mailto:${generalEmail}`, eventsEmail: `mailto:${eventsEmail}`,
    maps: mapsUrl, facebook: facebookUrl,
    instagram: `https://www.instagram.com/${instagramHandle}/`, instagramMessage: `https://ig.me/m/${instagramHandle}`
  });
  /** Every value the page shows, written for its language, by where it goes: { text, href, copy }. */
  const valuesOf = ({ happyHour, contacts }) => {
    const { reservationPhone, generalEmail, eventsEmail, eventsPhone, instagramHandle, facebookUrl } = contacts;
    const address = OC.t(contacts.address), place = placeOf(address);
    return {
      text: {
        reservationPhone, generalEmail, eventsEmail, eventsPhone,
        address, street: place.street, streetName: place.streetName, houseNumber: place.houseNumber,
        instagram: `@${instagramHandle}`, facebook: facebookName(facebookUrl),
        discount: `−${happyHour.discountPercent}%`, happyHour: `${happyHour.from}–${happyHour.to}`
      },
      href: linksOf(contacts),
      copy: { eventsEmail, eventsPhone }
    };
  };
  // the box itself as well as what is inside it: a box can be a single link
  const within = ({ box, selector }) => [...(box.matches(selector) ? [box] : []), ...box.querySelectorAll(selector)];
  const valueFor = ({ values, key }) => {
    if (!(key in values)) throw new Error(`no venue value "${key}"`);   // a mistake in the HTML: the part shows as unavailable
    return values[key];
  };
  const fillBox = ({ box, venue }) => {
    const { text, href, copy } = valuesOf(venue);
    within({ box, selector: '[data-oc-text]' }).forEach(el => { el.textContent = valueFor({ values: text, key: el.dataset.ocText }); });
    // An element becomes a link as it gets its address, and browsers keep a link's colours apart (for :visited): the
    // gold button's colour transition would run as it lands, under reduced motion too. So it lands with none
    within({ box, selector: '[data-oc-href]' }).forEach(el => {
      el.style.transition = 'none';
      el.href = valueFor({ values: href, key: el.dataset.ocHref });
      void getComputedStyle(el).backgroundColor;   // the new style, taken now, while there is nothing to animate
      el.style.transition = '';
    });
    within({ box, selector: '[data-oc-copy]' }).forEach(el => { el.dataset.copy = valueFor({ values: copy, key: el.dataset.ocCopy }); });
  };
  document.querySelectorAll('[data-oc-venue]').forEach(box => OC.fill(box, PATH, venue => fillBox({ box, venue })));

  /* The home page's structured data (JSON-LD, BarOrPub): the HTML holds what the venue settings don't (the name, the
     images, geo, the map, the menu, the country); the telephone, the street, postcode and city, the opening hours and
     the profiles (sameAs) are added from them. Days with the same hours in a row, Monday first, make one
     OpeningHoursSpecification; a closed day has none. When the settings can't be had the block stays as it is. */
  const openingHours = weeklySchedule => {
    const specs = [];   // { days, until (the last day's place in WEEK), opens, closes }
    WEEK.forEach(({ key, d }, i) => {
      const day = weeklySchedule[key], last = specs[specs.length - 1], name = OC.dayNames.en[d];
      if (!day) return;
      if (last && last.until === i - 1 && last.opens === day.opensAt && last.closes === day.closesAt) {
        last.days.push(name);
        last.until = i;
      } else specs.push({ days: [name], until: i, opens: day.opensAt, closes: day.closesAt });
    });
    return specs.map(({ days, opens, closes }) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: days.length > 1 ? days : days[0], opens, closes }));
  };
  const barSchema = [...document.querySelectorAll('script[type="application/ld+json"]')].find(s => /"BarOrPub"/.test(s.textContent));
  if (barSchema) {
    OC.load(PATH).then(({ weeklySchedule, contacts }) => {
      const href = linksOf(contacts), place = placeOf(OC.t(contacts.address)), data = JSON.parse(barSchema.textContent);
      Object.assign(data, {
        telephone: href.reservationPhone.slice('tel:'.length),
        address: { ...data.address, streetAddress: place.street, addressLocality: place.city, postalCode: place.postcode },
        openingHoursSpecification: openingHours(weeklySchedule),
        sameAs: [href.instagram, href.facebook]
      });
      barSchema.textContent = JSON.stringify(data, null, 2);
    }, () => {});
  }
}
// [/#39 venue]

// [#40 categories] shots, sets and spirits on the menu, from the backend
// (#49 added the Special night's gate: each part draws through OC.unlessNight, and the structured data is listed apart
// from them, the regular menu's whether or not a night is shown; and OC.menuRows and OC.menuChip, the rows and the chip
// a night's own groups and picked categories share)
// (#59 made the two parts' drawing take their box, and OC.showMenuCategories, which draws both in the regular menu's
// copy under a Special night's own)
{
  /* GET /public/categories answers { shots: [], sets: [], spirits: [] }, each section's categories in the bar's order:
       { slug, name: { bg, en }, servingSize: { bg, en } | null, items: [{ name: { bg, en }, note: { bg, en } | null, price }] }
     with only the items guests see, in order; price is whole cents, or null while the bar hasn't confirmed it ("—").
     A category with no item to show is left off the page. Two parts of the page show them, from the one request:
       the shots section   the heading's count and price, the shots' pour (kicker, lede), then a list per category: the
                           shots' first (in two columns, no heading of its own: the section's heading counts them), every
                           other one under its name, the sets' last. With no shot to show, the heading, kicker and lede
                           are left off too, and the sets show alone
       the spirits         one accordion per category, its id the category's slug, so the category bar (one chip each,
                           after the two fixed ones) and links such as #whisky reach it; a slug that is an id the page
                           already has gets neither, so no id is ever there twice. The heading's pour sentence
     The menu's structured data (the JSON-LD in the head) lists each section's categories too: the regular menu's, also
     while a Special night is shown in its place (#49).
     OC.showMenuCategories({ shotsBox, spiritsBox, menu, idFor }) draws both parts in a copy of their two sections
     (#59: the regular menu under a Special night's own, [#59 regular menu]): `menu` as GET /public/categories answers,
     each accordion's id given by `idFor` (its slug, or '' for none), and no chip in the category bar. A copy left with
     nothing (the night picked it all) is hidden, as the cocktails' sections are; it answers whether either has some. */
  const shotsBox = document.getElementById('shots');
  const spiritsBox = document.getElementById('spirits');
  if (shotsBox && spiritsBox && shotsBox.querySelector('[data-oc-shots]') && spiritsBox.querySelector('[data-oc-spirits]')) {
    const { node } = OC;
    const withItems = categories => categories.filter(category => category.items.length > 0);
    // an element's text, and the element hidden while it has none
    const showText = ({ el, text }) => { el.textContent = text; el.hidden = !text; };

    // one row: the name, a dotted leader (CSS), the price (an unconfirmed one plain ivory, not gold), the note under it
    const row = ({ name, note, price }) => {
      const r = node({ tag: 'div', className: 'mrow' });
      r.append(node({ tag: 'span', className: 'nm', text: OC.t(name) }), ' ',
        node({ tag: 'span', className: price === null ? 'pr tbd' : 'pr tnum', text: OC.euros(price) }));
      if (note) r.append(' ', node({ tag: 'span', className: 'sub', text: OC.t(note) }));
      return r;
    };
    const rowList = ({ items, className }) => {
      const list = node({ tag: 'div', className });
      list.append(...items.map(row));
      return list;
    };
    // a chip of the category bar, `name` leading to #id
    const chip = ({ id, name }) => {
      const a = node({ tag: 'a', className: 'chip', text: name });
      a.setAttribute('href', `#${id}`);
      return a;
    };
    Object.assign(OC, { menuRows: rowList, menuChip: chip });   // a Special night's parts have the same (#49)

    // The menu's structured data (its JSON-LD, in the head) names the page's sections; each gets its categories under
    // it, by name, in the menu's order: the shots section's (the shots' and the sets'), the spirits'. Those of the
    // regular menu, whether or not a Special night is shown in its place (#49): the page is the menu's
    const menuData = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .find(script => { try { return JSON.parse(script.textContent)['@type'] === 'Menu'; } catch (_) { return false; } });
    const listInMenuData = ({ anchor, categories }) => {
      const data = menuData && JSON.parse(menuData.textContent);
      const section = data && [].concat(data.hasMenuSection || []).find(s => String(s.url).endsWith(anchor));
      if (!section || !categories.length) return;
      section.hasMenuSection = categories.map(category => ({ '@type': 'MenuSection', name: OC.t(category.name) }));
      menuData.textContent = JSON.stringify(data, null, 2);
    };
    OC.load('/public/categories').then(menu => {
      listInMenuData({ anchor: '#shots', categories: withItems([...menu.shots, ...menu.sets]) });
      listInMenuData({ anchor: '#spirits', categories: withItems(menu.spirits) });
    }, () => { /* not to be had: the sections stay as the HTML names them */ });

    /* ---- the shots section ---- */
    // the count in each language's grammar: "1 шот", "21 шота"; "1 shot", "21 shots"
    const shotCount = n => (n === 1 ? OC.t({ bg: `${n} шот`, en: `${n} shot` }) : OC.t({ bg: `${n} шота`, en: `${n} shots` }));
    /* How many shots there are and what they cost. One price for all: "21 шота. Всеки е 3 €."; several: "21 шота от 3
       до 5 €." (the cocktails' heading's way). A shot whose price isn't confirmed counts, but its price doesn't; with
       none confirmed the heading gives the count alone */
    const shotsHeading = items => {
      const count = shotCount(items.length);
      const prices = items.map(item => item.price).filter(price => price !== null);
      if (!prices.length) return `${count}.`;
      const low = Math.min(...prices), high = Math.max(...prices);
      if (low === high) return OC.t({ bg: `${count}. Всеки е ${OC.euros(low)}.`, en: `${count}. Every one is ${OC.euros(low)}.` });
      // in Bulgarian a range gives the sign once, at its end ("от 3 до 4,50 €"); in English each price has its own
      const bgLow = OC.euros(low).replace(' €', '');
      return OC.t({ bg: `${count} от ${bgLow} до ${OC.euros(high)}.`, en: `${count}, ${OC.euros(low)} to ${OC.euros(high)}.` });
    };

    // the shots section `box` (the page's own, or a copy of it), given the categories: true when it has some to show
    const showShots = ({ box, menu }) => {
      const groups = box.querySelector('[data-oc-shots]');
      const shots = withItems(menu.shots), sets = withItems(menu.sets);
      // the heading, the kicker and the lede are the shots': with none to show they stay hidden, and the sets show alone
      if (shots.length) {
        const first = shots.find(category => category.servingSize);
        const pour = first ? OC.t(first.servingSize) : '';
        box.querySelector('.sec-h').hidden = false;
        showText({ el: box.querySelector('.kick'), text: pour });
        showText({ el: box.querySelector('.sec-h h2'), text: shotsHeading(shots.flatMap(category => category.items)) });
        showText({
          el: box.querySelector('.sec-h .lede'),
          text: [
            pour && OC.t({ bg: `По ${pour}.`, en: `${pour} each.` }),
            sets.length > 0 && OC.t({ bg: 'Сетовете са отделно, най-долу.', en: 'The sets are separate, at the bottom.' })
          ].filter(Boolean).join(' ')
        });
      }
      const groupHeading = category => node({ tag: 'h3', className: 'disp h3 sets-h', text: OC.t(category.name) });
      shots.forEach((category, i) => {
        if (i > 0) groups.append(groupHeading(category));
        groups.append(rowList({ items: category.items, className: 'mlist cols' }));
      });
      sets.forEach(category => groups.append(groupHeading(category), rowList({ items: category.items, className: 'mlist' })));
      return shots.length + sets.length > 0;
    };
    OC.fill(shotsBox, '/public/categories', menu => OC.unlessNight(() => showShots({ box: shotsBox, menu })));

    /* ---- the spirits ---- */
    const chips = document.querySelector('.catnav nav');
    const CHEVRON = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    // its summary: the name, then the pour and how many there are ("50 ml · 7"), or the count alone
    const accordion = ({ category, id, open }) => {
      const details = node({ tag: 'details', className: 'mcat' });
      if (id) details.id = id;
      details.open = open;
      const summary = document.createElement('summary');
      const meta = [category.servingSize && OC.t(category.servingSize), category.items.length].filter(Boolean).join(' · ');
      const chevron = node({ tag: 'span', className: 'chev' });
      chevron.innerHTML = CHEVRON;
      summary.append(node({ tag: 'span', className: 't', text: OC.t(category.name) }), ' ',
        node({ tag: 'span', className: 'meta tnum', text: meta }), ' ', chevron);
      details.append(summary, rowList({ items: category.items, className: 'mlist' }));
      return details;
    };

    /* The heading's pour sentence, with the numbers from the categories: the pour most of them share, and tequila's
       (the category with the slug "tequila", which the sentence names) when it differs, by its amount alone when the
       unit is the same: "Мерим по 50 ml, текилата по 25." Without a pour the heading stays as the HTML has it. */
    const pourSentence = categories => {
      const pours = categories.filter(c => c.servingSize).map(c => OC.t(c.servingSize));
      const count = pour => pours.filter(p => p === pour).length;
      const usual = pours.reduce((best, pour) => (count(pour) > count(best) ? pour : best), pours[0]);
      if (!usual) return '';
      const tequila = categories.find(c => c.slug === 'tequila' && c.servingSize);
      const tequilaPour = tequila && OC.t(tequila.servingSize);
      // a pour's number and its unit, its last word: '25 ml' → { amount: '25', unit: 'ml' }; '25ml' is all amount
      const amountAndUnit = pour => { const m = /^(.*?)\s+(\S+)$/.exec(pour); return m ? { amount: m[1], unit: m[2] } : { amount: pour, unit: '' }; };
      const tequilaWords = tequilaPour && tequilaPour !== usual
        && (amountAndUnit(tequilaPour).unit === amountAndUnit(usual).unit ? amountAndUnit(tequilaPour).amount : tequilaPour);
      return tequilaWords
        ? OC.t({ bg: ` Мерим по ${usual}, текилата по ${tequilaWords}.`, en: ` We pour ${usual}, tequila ${tequilaWords}.` })
        : OC.t({ bg: ` Мерим по ${usual}.`, en: ` We pour ${usual}.` });
    };

    // the spirits section `box` (the page's own, or a copy of it), given the categories: `chipsRow` gets a chip for each
    // accordion with an id (none without), and `idFor` gives each its id. True when it has some to show
    const showSpirits = ({ box, menu, chipsRow, idFor = OC.freeId }) => {
      const accordions = box.querySelector('[data-oc-spirits]');
      const categories = withItems(menu.spirits);
      categories.forEach((category, i) => {
        const id = idFor(category.slug);
        accordions.append(accordion({ category, id, open: i === 0 }));
        if (id && chipsRow) chipsRow.append(chip({ id, name: OC.t(category.name) }));
      });
      showText({ el: box.querySelector('.sec-h h2 span'), text: pourSentence(categories) });
      return categories.length > 0;
    };
    OC.fill(spiritsBox, '/public/categories', menu => OC.unlessNight(() => showSpirits({ box: spiritsBox, menu, chipsRow: chips })));

    OC.showMenuCategories = ({ shotsBox: shotsCopy, spiritsBox: spiritsCopy, menu, idFor }) => {
      shotsCopy.hidden = !showShots({ box: shotsCopy, menu });
      spiritsCopy.hidden = !showSpirits({ box: spiritsCopy, menu, chipsRow: null, idFor });
      return !shotsCopy.hidden || !spiritsCopy.hidden;
    };
  }
}
// [/#40 categories]

// [#41 cocktails] the cocktails on the menu and the home page, from the backend: the signature ones, and (#45) the
// classic ones
// (#49 added the Special night's gate: the menu's part draws through OC.unlessNight; and OC.showMenuCocktails, the
// drawing of the menu's two sections, which a night's picked cocktails share, without the filter)
// (#58 made the chips from the bases the Admin keeps)
// (#59 made that drawing take its two sections, OC.menuCocktailsIn, for the regular menu's copy of them under a Special
// night's own, with its filter; and OC.baseSpirits, so both filters read the bases one way)
{
  /* GET /public/cocktails answers the cocktails guests see, the signature ones first, each kind in the bar's order for
     it (each one's position, set in the admin):
       [{ slug, name, signature, slogan: { bg, en } | null, description: { bg, en } | null, ingredients: { bg, en },
          baseSpirit, volumeMl, price, accentColour | null, featured, photo: { path, width, height, alt: { bg, en } } | null }]
     A signature cocktail (signature: true) has its slogan, description, accent colour and photo; a classic one (#45)
     has none of them, and is never featured. price is whole cents; accentColour names one of the drink colour tokens
     (garden → --d-garden); photo.path is where the backend serves the photo, from its own address. The one request
     fills every part:
       the menu    the signature cocktails' heading (their count and prices) and a card each; the classic cocktails'
                   section (with none, it and its chip in the category bar stay hidden), its heading and a row each;
                   the filter's chips, one for each base spirit the Admin keeps that a cocktail is on, each with its
                   count of both kinds (#58: GET /public/base-spirits, [{ id, name: { bg, en } }] in the Admin's order,
                   read beside the cocktails; the menu draws once both are in). The filter itself is [#12 cocktails].
                   A Special night's picked cocktails are drawn in the same two sections, by the same show(), without
                   the filter (#49); the regular menu under a night's own in a copy of them (#59), by the same
                   showWithFilter(), with its own filter
       home        the signature cocktails only: the story's count; the carousel, the featured ones (with none, the
                   section goes; its behaviour is [#10 carousel]); the index, every one, and its count (its behaviour
                   is [#10 index])
     A signature cocktail always has its photo; one that doesn't load gives way to a stand-in in its place (standInFor
     below). */
  const signatureOnes = cocktails => cocktails.filter(c => c.signature);
  const { node } = OC;
  const inDrinkColour = ({ el, cocktail }) => { el.setAttribute('style', `--drink:var(--d-${cocktail.accentColour})`); return el; };
  // a cocktail's volume, as every part writes it ("280 ml")
  const volumeOf = cocktail => `${cocktail.volumeMl} ml`;
  // the first glass, slide, row or preview of its kind carries class "on": the one shown first
  const firstOn = ({ className = '', first }) => (first ? `${className} on`.trim() : className);

  /* The stand-in for a photo: two soft patches of the drink's own colour (CSS .pool), where the drink would be in the
     glass and a little spilt on the bar below. It takes the photo's place with the photo's class, so it fills the same
     box and nothing moves. `name` makes it an image named as the photo is (the menu card's); without, it is decoration,
     as the home page's photos are */
  const standInFor = ({ className = '', data = {}, name = '' }) => {
    const pool = node({ tag: 'span', className: `${className} pool`.trim() });
    Object.assign(pool.dataset, data);
    if (name) { pool.setAttribute('role', 'img'); pool.setAttribute('aria-label', name); }
    return pool;
  };
  /* A cocktail's photo, from the backend, its width and height the photo's own, so its place is kept before it arrives.
     `alt` names it, or '' (decoration). One that fails to load gives way to the stand-in, taking over whatever the page
     has made of it by then (a preview marked as the one shown) */
  const photoOf = ({ cocktail, className = '', alt = '', decoding }) => {
    const { photo } = cocktail;
    const img = node({ tag: 'img', className });
    Object.assign(img, { alt, width: photo.width, height: photo.height, loading: 'lazy' });
    if (decoding) img.decoding = decoding;
    img.addEventListener('error', () => img.replaceWith(standInFor({ className: img.className, data: img.dataset, name: alt })), { once: true });
    img.src = `${OC.backend}/${photo.path}`;
    return img;
  };
  // A list of ingredients whose words before the first comma are bold: the base spirit, as the design sets it
  // ("<b>уиски</b>, ягода, касис, лимон"). A line with no comma has nothing bold
  const boldToFirstComma = ({ el, text }) => {
    const cut = text.indexOf(',');
    if (cut < 0) el.textContent = text;
    else el.append(node({ tag: 'b', text: text.slice(0, cut) }), text.slice(cut));
    return el;
  };

  /* ---- the menu ---- */
  const grid = document.querySelector('[data-oc-grid]');
  if (grid) {
    const count = n => OC.t(n === 1 ? { bg: '1 коктейл', en: '1 cocktail' } : { bg: `${n} коктейла`, en: `${n} cocktails` });
    // "13 коктейла от 6 до 12 €." / "13 cocktails, €6 to €12."; one price for all: "6 коктейла по 8 €." / "6 cocktails,
    // €8 each."; one cocktail: "1 коктейл за 8 €." / "1 cocktail, €8."
    const summary = cocktails => {
      const n = cocktails.length, prices = cocktails.map(c => c.price);
      const low = Math.min(...prices), high = Math.max(...prices);
      if (low !== high) {
        // in Bulgarian a range gives the sign once, at its end ("от 6 до 12 €"), so the low price goes without the " €"
        // OC.euros ends a Bulgarian price with; in English each price has its own
        const bgLow = OC.euros(low).replace(' €', '');
        return OC.t({ bg: `${count(n)} от ${bgLow} до ${OC.euros(high)}.`, en: `${count(n)}, ${OC.euros(low)} to ${OC.euros(high)}.` });
      }
      if (n === 1) return OC.t({ bg: `${count(n)} за ${OC.euros(low)}.`, en: `${count(n)}, ${OC.euros(low)}.` });
      return OC.t({ bg: `${count(n)} по ${OC.euros(low)}.`, en: `${count(n)}, ${OC.euros(low)} each.` });
    };
    // its id (`id`, or none for '') is its slug, the address of its card (the home page's index links to it), unless
    // the page already has an element by that id (a category of the same name): never the same id twice
    const card = ({ cocktail, id }) => {
      const article = inDrinkColour({ el: node({ tag: 'article', className: 'cc' }), cocktail });
      if (id) article.id = id;
      article.dataset.base = cocktail.baseSpirit;
      const alt = OC.t(cocktail.photo.alt);
      const meta = node({ tag: 'p', className: 'cc-meta' });
      meta.append(node({ tag: 'span', className: 'tnum', text: volumeOf(cocktail) }),
        node({ tag: 'b', className: 'price tnum', text: OC.euros(cocktail.price) }));
      const body = node({ tag: 'div', className: 'cc-body' });
      body.append(node({ tag: 'h3', className: 'cc-name', text: cocktail.name }),
        node({ tag: 'p', className: 'cc-ing', text: OC.t(cocktail.ingredients) }), meta);
      const well = node({ tag: 'div', className: 'cc-well' });
      well.append(photoOf({ cocktail, alt, decoding: 'async' }));
      article.append(well, body);
      return article;
    };
    /* ---- the classic cocktails (#45): a row each, as the menu's rows are ("Negroni · 120 ml", its price on the right,
       its ingredients under it), each with its base spirit for the filter ---- */
    const classicRow = cocktail => {
      const row = node({ tag: 'div', className: 'mrow' });
      row.dataset.base = cocktail.baseSpirit;
      row.append(node({ tag: 'span', className: 'nm', text: `${cocktail.name} · ${volumeOf(cocktail)}` }), ' ',
        node({ tag: 'span', className: 'pr tnum', text: OC.euros(cocktail.price) }), ' ',
        node({ tag: 'span', className: 'sub', text: OC.t(cocktail.ingredients) }));
      return row;
    };
    /* ---- the filter's chips (#58): «Всички», in the HTML, then one made here for each base spirit the Admin keeps that
       a cocktail is on, in the Admin's order, its name in the page's language. Each counts the cocktails of both kinds
       on it (a pick filters both sections); «Всички» counts them all. A base no cocktail is on gets no chip; a cocktail
       on a base that isn't on the list (deleted meanwhile) shows under «Всички» only. With no chip to make, the filter
       and the heading's words about it stay hidden. The filter itself is [#12 cocktails] ---- */
    // the bases that get a chip, each with how many cocktails are on it, in the Admin's order
    const chipsFor = ({ bases, cocktails }) => bases
      .map(base => ({ base, count: cocktails.filter(c => c.baseSpirit === base.id).length }))
      .filter(({ count }) => count > 0);
    // a chip as the HTML's «Всички» is: its name, then its count
    const baseChip = ({ base, count }) => {
      const chip = node({ tag: 'button', className: 'chip', text: `${OC.t(base.name)} ` });
      chip.type = 'button';
      chip.dataset.base = base.id;
      chip.setAttribute('aria-pressed', 'false');
      chip.append(node({ tag: 'small', text: String(count) }));
      return chip;
    };

    /* The menu's two cocktail sections, `section` (the signature ones', [data-oc-grid] in it) and `classicsSection`
       ([data-oc-classics] in it): the page's own, or a copy of them (#59). `idFor` gives each card its id. The chips in
       the category bar are the ones that lead to them by their ids (a copy has none). Returns their drawing:
         show({ signatureCocktails, classicCocktails, filter })   OC.showMenuCocktails, below
         showWithFilter({ cocktails, bases })   every cocktail of a menu, as GET /public/cocktails answers them, with the
                                                filter's chips for the bases (none without), as the regular menu is;
                                                true when there was a cocktail to draw */
    const cocktailsIn = ({ section, classicsSection, idFor = OC.freeId }) => {
      const cardsBox = section.querySelector('[data-oc-grid]');
      const heading = section.querySelector('.sec-h h2');
      const classicsList = classicsSection && classicsSection.querySelector('[data-oc-classics]');
      const chipOf = part => part && document.querySelector(`.catnav a[href="#${part.id}"]`);
      const signatureChip = chipOf(section), classicsChip = chipOf(classicsSection);
      const chipBox = section.querySelector('[data-oc-filter]');

      /* The two sections, given their cocktails: the signature ones' heading (their count and prices) and a card each,
         the classic ones' heading and a row each (with none, their section and its chip stay hidden). `filter` says
         whether the base-spirit filter goes with them, and the heading's words about it: the regular menu's does, a
         Special night's doesn't (#49). With no signature cocktail, their heading and cards go; their section goes too,
         its chip with it, unless the filter stays in it. Every card and row is made before any goes in, so one that can't
         be made leaves the page as it was */
      const show = ({ signatureCocktails, classicCocktails, filter }) => {
        const cards = signatureCocktails.map(cocktail => card({ cocktail, id: idFor(cocktail.slug) }));
        const rows = classicsList ? classicCocktails.map(classicRow) : [];
        // appended, never put in place of what is there: the grid holds nothing else of its own
        cardsBox.append(...cards);
        if (cards.length) heading.querySelector('[data-oc-sig-sum]').textContent = summary(signatureCocktails);
        heading.querySelector('[data-oc-filter-words]').hidden = !filter;
        heading.hidden = !cards.length;
        // with only classic ones, the signature cocktails' part is left with nothing, as a pick would leave it
        section.querySelector('.sec-h').hidden = cardsBox.hidden = !cards.length && classicCocktails.length > 0;
        section.hidden = !cards.length && !filter;
        if (signatureChip) signatureChip.hidden = section.hidden;
        if (rows.length) {
          classicsList.append(...rows);
          classicsSection.querySelector('h2').textContent = summary(classicCocktails);
          classicsSection.hidden = false;
          if (classicsChip) classicsChip.hidden = false;
        }
      };

      const showFilter = ({ chips, total }) => {
        if (!chips.length) return;
        const allChip = chipBox.querySelector('[data-base="all"]');
        allChip.querySelector('small').textContent = total;
        allChip.hidden = false;
        chipBox.append(...chips.map(baseChip));
        section.querySelector('.sig-filter').hidden = false;
      };
      const showWithFilter = ({ cocktails, bases }) => {
        const chips = chipsFor({ bases, cocktails });
        show({ signatureCocktails: signatureOnes(cocktails), classicCocktails: cocktails.filter(c => !c.signature), filter: chips.length > 0 });
        showFilter({ chips, total: cocktails.length });
        return cocktails.length > 0;
      };
      return { show, showWithFilter };
    };
    OC.menuCocktailsIn = cocktailsIn;

    const section = grid.closest('section');
    const classicsList = document.querySelector('[data-oc-classics]');
    const own = cocktailsIn({ section, classicsSection: classicsList && classicsList.closest('section') });
    OC.showMenuCocktails = own.show;
    // the base spirits the Admin keeps (#58), for the filter's chips: asked for beside the cocktails, not after them.
    // Without them (the read failed or took too long) there is no filter, and every cocktail shows
    const basesRead = OC.load('/public/base-spirits').catch(() => []);
    OC.baseSpirits = () => basesRead;
    OC.fill(section, '/public/cocktails', all => OC.unlessNight(() => basesRead.then(bases => own.showWithFilter({ cocktails: all, bases }))));
  }

  /* ---- home: the story's count ---- */
  // Until it arrives, and without it, the sentence has no number ("с авторски коктейли")
  const storyCount = document.querySelector('[data-oc-story-count]');
  if (storyCount) {
    OC.fill(storyCount.closest('section'), '/public/cocktails', all => {
      const n = signatureOnes(all).length;
      if (n) storyCount.textContent = OC.t(n === 1 ? { bg: '1 авторски коктейл', en: '1 cocktail of our own' } : { bg: `${n} авторски коктейла`, en: `${n} cocktails of our own` });
    });
  }

  /* ---- home: the carousel, the featured ones ---- */
  const feat = document.querySelector('.v2-feat');
  if (feat) {
    const glasses = feat.querySelector('.v2-feat-imgs'), text = feat.querySelector('.v2-feat-txt');
    // how long each glass holds: 2.5 s for the glass, then 0.3 s a word to read (its slogan and the line under it), never
    // under 6 s, in half-second steps (the prototype's rule, site-v2.js); read by [#10 carousel] from data-dwell
    const words = s => s.split(/\s+/).filter(Boolean).length;
    const dwell = lines => Math.max(6000, Math.round((2500 + 300 * words(lines.join(' '))) / 500) * 500);
    const glass = ({ cocktail, first }) => {
      const figure = inDrinkColour({ el: node({ tag: 'figure', className: firstOn({ className: 'v2-feat-img', first }) }), cocktail });
      figure.dataset.dwell = dwell([OC.t(cocktail.slogan), OC.t(cocktail.description)]);
      figure.append(photoOf({ cocktail }), node({ tag: 'figcaption', text: cocktail.name }));
      return figure;
    };
    const slide = ({ cocktail, number, of }) => {
      const el = node({ tag: 'div', className: firstOn({ className: 'v2-feat-slide', first: number === 1 }) });
      el.setAttribute('role', 'group');
      el.setAttribute('aria-roledescription', OC.t({ bg: 'слайд', en: 'slide' }));
      el.setAttribute('aria-label', `${number} ${OC.t({ bg: 'от', en: 'of' })} ${of}`);
      if (number > 1) el.setAttribute('aria-hidden', 'true');   // only the one on screen is there for assistive tech
      const meta = node({ tag: 'p', className: 'v2-feat-meta tnum' });
      meta.append(node({ tag: 'span', text: cocktail.name }), node({ tag: 'span', text: volumeOf(cocktail) }),
        node({ tag: 'b', text: OC.euros(cocktail.price) }));
      // the line under the slogan: most give the ingredients, the base spirit in bold, as the index does; one that says
      // more (Tarator's "Нашият е в чаша: водка, …") is a sentence, with nothing bold
      const description = OC.t(cocktail.description), lede = node({ tag: 'p', className: 'v2-lede' });
      if (description === OC.t(cocktail.ingredients)) boldToFirstComma({ el: lede, text: description });
      else lede.textContent = description;
      el.append(node({ tag: 'p', className: 'v2-feat-slogan', text: OC.t(cocktail.slogan) }), lede, meta);
      return el;
    };
    OC.fill(feat, '/public/cocktails', all => {
      const featured = signatureOnes(all).filter(c => c.featured);
      glasses.append(...featured.map((cocktail, i) => glass({ cocktail, first: i === 0 })));
      feat.querySelector('.v2-feat-stack').append(...featured.map((cocktail, i) => slide({ cocktail, number: i + 1, of: featured.length })));
      feat.querySelector('[data-v2-total]').textContent = featured.length;
      glasses.hidden = text.hidden = !featured.length;
      feat.hidden = !featured.length;
    });
  }

  /* ---- home: the index, every one ---- */
  const index = document.querySelector('.v2-idx');
  if (index) {
    const list = index.querySelector('.v2-list'), preview = index.querySelector('.v2-prev');
    const row = ({ cocktail, first }) => {
      const li = inDrinkColour({ el: node({ tag: 'li', className: firstOn({ className: 'v2-row', first }) }), cocktail });
      li.dataset.v2Pick = cocktail.slug;
      const name = node({ tag: 'a', className: 'nm', text: cocktail.name });
      name.setAttribute('href', `mainmenu/index.html#${cocktail.slug}`);   // its card on the menu
      li.append(photoOf({ cocktail, className: 'th' }), name,
        boldToFirstComma({ el: node({ tag: 'span', className: 'ing' }), text: OC.t(cocktail.ingredients) }),
        node({ tag: 'span', className: 'ml tnum', text: volumeOf(cocktail) }),
        node({ tag: 'span', className: 'pr tnum', text: OC.euros(cocktail.price) }));
      return li;
    };
    const previewOf = ({ cocktail, first }) => {
      const glass = photoOf({ cocktail, className: firstOn({ first }) });
      glass.dataset.v2Img = cocktail.slug;
      return glass;
    };
    OC.fill(index, '/public/cocktails', all => {
      const signatureCocktails = signatureOnes(all);
      list.append(...signatureCocktails.map((cocktail, i) => row({ cocktail, first: i === 0 })));
      preview.append(...signatureCocktails.map((cocktail, i) => previewOf({ cocktail, first: i === 0 })));
      if (signatureCocktails.length) inDrinkColour({ el: preview, cocktail: signatureCocktails[0] });
      index.querySelector('[data-oc-index-count]').textContent = signatureCocktails.length;
      index.hidden = !signatureCocktails.length;
    });
  }
}
// [/#41 cocktails]

// [#49 special night] the Special night that's on, in place of the regular menu (the menu page only)
// (#59 added the regular menu under the night's own, when the night shows it: made by [#59 regular menu]'s maker, with
// the night's ids, before the page changes; put at the end of the menu, its chip last)
{
  /* GET /public/special-night answers the night that's on, or null while none is (see "the Special night that's on"
     above: OC.specialNight, OC.nightShown):
       { title: { bg, en }, shortText: { bg, en } | null, banner: { path, width, height, alt: { bg, en } },
         menu: { ownGroups: [{ id, name: { bg, en }, servingSize: { bg, en } | null, items: [{ name, note, price }] }],
                 signatureCocktails: [a cocktail as GET /public/cocktails writes one, its price the night's],
                 classicCocktails: [the same],
                 categories: [a category as GET /public/categories writes one],
                 regular: the regular menu under the night's own (#59, [#59 regular menu]), or null (none) } }
     The menu holds only what guests see (no hidden line, no part left empty), each part in the bar's order.
     OC.showSpecialNight(night) draws it in the page's place for it, with the regular menu's own drawing (OC.menuRows,
     OC.menuChip, OC.showMenuCocktails); the shared part above calls it once the answer is in, and only then sets the
     page's menu to 'night'. It makes all of the night's own first, apart from the page, and [#41 cocktails] makes every
     card and row before it puts any in: a night it can't draw (its promise fails) leaves the page as it was, for the
     regular menu.
       the head      the Banner, whole, right under the header (its width and height kept for it before it arrives), the
                     title as the page's one h1 and the short text ([data-oc-night]). The menu's title block, with its
                     happy hour line, goes
       the menu      in its fixed order: each own group ([data-oc-night-groups]), the picked signature cocktails as cards
                     in the signature cocktails' section and the classic ones as rows in theirs (each section shown only
                     with some, its heading counting them, without the filter or the words about it), each picked
                     category ([data-oc-night-categories]). An own group or a category is a part of its own, a section:
                     a heading, its pour ("По 50 ml."), and its rows, always open. The shots and the spirits go. Then,
                     when the night shows it, the regular menu under it (#59, [#59 regular menu])
       the ids       each part's anchor: an own group's id, a category's slug. The regular menu's parts that go (its
                     title block, the shots, the spirits) give theirs up, so a picked Shots category is #shots; a picked
                     signature cocktail's card keeps its slug; an id the page has already, or another part of the night,
                     is left to it: no id is ever there twice. The regular menu under it (#59) takes the ids the night
                     leaves free: a link to its shots or spirits (#shots, #spirits) lands there
       the chips     one for each part there is, in its order; the regular menu's go, but for the cocktails' sections
                     the night has; the regular menu under it has one, last (#59). With none, the category bar goes too
     A link to a part of the page the night doesn't have (a cocktail it didn't pick) leaves the page at the top; with the
     regular menu under the night's own (#59), it lands there when that has the part (#blue, #vodka, #shots). */
  const menu = menuBody;   // the shared part's: the menu page's menu, or null on any other page
  const head = menu && menu.querySelector('[data-oc-night]');
  if (head) {
    const { node } = OC;
    const groupsBox = menu.querySelector('[data-oc-night-groups]');
    const categoriesBox = menu.querySelector('[data-oc-night-categories]');
    const chipsRow = document.querySelector('.catnav nav');
    // the regular menu's own parts, which go while a night is shown, and the shots' chip
    const regularOnly = [menu.querySelector('.menu-head'), document.getElementById('shots'), document.getElementById('spirits')].filter(Boolean);
    const shotsChip = chipsRow && chipsRow.querySelector('a[href="#shots"]');
    let headings = 0;   // each heading's id, for its section's name: the night's parts are counted, never named twice

    /** The night's head, made apart from the page: the Banner, then the title and the short text. */
    const headOf = ({ title, shortText, banner }) => {
      const img = node({ tag: 'img', className: 'night-banner' });
      Object.assign(img, { alt: OC.t(banner.alt), width: banner.width, height: banner.height, decoding: 'async' });
      img.src = `${OC.backend}/${banner.path}`;
      const h1 = node({ tag: 'h1', className: 'disp h1', text: OC.t(title) });
      h1.id = 'special-night-h';
      const words = node({ tag: 'div', className: 'inner' });
      words.append(h1);
      if (shortText) words.append(node({ tag: 'p', className: 'lede', text: OC.t(shortText) }));
      return [img, words];
    };

    /**
     * The ids of a night's parts, as they are made: the one a part asks for, or '' (none) when it is taken. The cards'
     * (`cards`, the picked signature cocktails' slugs) are taken first; the regular menu's parts that go give theirs up.
     */
    const idsOf = ({ cards }) => {
      const given = new Set(cards);
      return wanted => {
        const there = document.getElementById(wanted);
        if (given.has(wanted) || (there && !regularOnly.includes(there))) return '';
        given.add(wanted);
        return wanted;
      };
    };

    /* An own group or a picked category, made apart from the page: a section, its heading and pour, and its rows.
       Returns the section and the chip that leads to it (none without an id) */
    const part = ({ id, name, servingSize, items }) => {
      const section = node({ tag: 'section', className: 'night-part' });
      if (id) section.id = id;
      const heading = node({ tag: 'h2', className: 'disp h2', text: OC.t(name) });
      heading.id = `special-night-part-${++headings}`;
      section.setAttribute('aria-labelledby', heading.id);
      const top = node({ tag: 'div', className: 'sec-h' });
      top.append(heading);
      const pour = servingSize && OC.t(servingSize);
      if (pour) top.append(node({ tag: 'p', className: 'lede', text: OC.t({ bg: `По ${pour}.`, en: `${pour} each.` }) }));
      section.append(top, OC.menuRows({ items, className: 'mlist' }));
      return { section, chip: id ? OC.menuChip({ id, name: OC.t(name) }) : null };
    };
    /** The parts in their box ([data-oc-night-groups], [data-oc-night-categories]), shown with some. */
    const showParts = ({ box, parts }) => {
      const inner = node({ tag: 'div', className: 'inner' });   // the menu's side gutter, as every section has
      inner.append(...parts.map(p => p.section));
      box.append(inner);
      box.hidden = !parts.length;
    };
    const chipsOf = parts => parts.map(p => p.chip).filter(Boolean);

    /** The night drawn, given the maker of the regular menu under its own (#59), or null for none. */
    const draw = ({ night, makeRegular }) => {
      const { ownGroups, signatureCocktails, classicCocktails, categories } = night.menu;
      // the night's own, made apart from the page: if any of it can't be made, nothing on the page has changed
      const idFor = idsOf({ cards: signatureCocktails.map(cocktail => cocktail.slug) });
      const top = headOf(night);
      const groups = ownGroups.map(group => part({ ...group, id: idFor(group.id) }));
      const picked = categories.map(category => part({ ...category, id: idFor(category.slug) }));
      // the regular menu under it (#59), made apart from the page too, its ids after the night's own: { section, chip },
      // or null (none, or nothing in it)
      const regular = makeRegular ? makeRegular({ idFor }) : null;
      // the picked cocktails in the cocktails' sections, without the filter ([#41 cocktails], which makes every card and
      // row before it puts any in)
      OC.showMenuCocktails({ signatureCocktails, classicCocktails, filter: false });

      // then the rest, in place of the regular menu's own parts
      regularOnly.forEach(el => { el.hidden = true; el.removeAttribute('id'); });
      head.append(...top);
      head.setAttribute('aria-labelledby', 'special-night-h');
      head.hidden = false;
      showParts({ box: groupsBox, parts: groups });
      showParts({ box: categoriesBox, parts: picked });
      if (regular) menu.append(regular.section);   // under all of the night's own (#59)
      if (chipsRow) {
        if (shotsChip) shotsChip.hidden = true;
        chipsRow.prepend(...chipsOf(groups));   // before the cocktails' chips, as the groups are before their sections
        chipsRow.append(...chipsOf(picked), ...chipsOf(regular ? [regular] : []));
        chipsRow.closest('.catnav').hidden = !chipsRow.querySelector('a:not([hidden])');
      }

      // a link to a part the night doesn't have: the browser may have jumped there while the regular menu waited unseen
      let target = null;
      try { target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (_) { /* a malformed hash */ }
      if (location.hash.length > 1 && !(target && target.getClientRects().length)) scrollTo(0, 0);
    };
    // the regular menu under it (#59) waits for what its maker needs; a backend from before #59 sends no `regular`: off
    OC.showSpecialNight = night => Promise.resolve()
      .then(() => (night.menu.regular ? OC.regularMenuPart(night.menu.regular) : null))
      .then(makeRegular => draw({ night, makeRegular }));
  }
}
// [/#49 special night]

// [#59 regular menu] the regular menu under a Special night's own, when the night shows it (the menu page only)
{
  /* A night with «Покажи и редовното меню» ticked (#59) comes with its menu's `regular`, from GET /public/special-night
     and from the preview's read (#50): the regular menu as it is now, less every cocktail and category the night picks,
     in the shapes of the regular menu's own reads:
       regular: { cocktails: [as GET /public/cocktails writes them], categories: { shots, sets, spirits }, as
                  GET /public/categories writes them }
     It is null while the switch is off, and a backend from before #59 sends none: then the page is as #49 draws it.
     OC.regularMenuPart(regular) answers a promise of its maker, once the base spirits are in (OC.baseSpirits, which
     [#41 cocktails] asks for as the page starts; without them, no filter). [#49 special night] calls the maker as
     it draws the night, once the night's own parts are made and before it changes the page, with the function that
     gives out the night's ids. The maker makes the whole part, apart from the page, and answers { section, chip }, or
     null when nothing would be in it:
       the heading   «Редовно меню» / "Regular menu", an h2 set as the regular menu's title is (.disp.h1), but not lit,
                     as the night's title isn't (css/styles.css); the part's name
       the sections  a copy of each of the regular menu's own four (the signature cocktails with their filter, the
                     classic ones, the shots, the spirits), taken as this script starts, before anything is drawn in
                     them, and drawn by the regular menu's own drawing (OC.menuCocktailsIn, OC.showMenuCategories). A
                     copy with nothing to show stays hidden. Its filter is its own (OC.cocktailFilter): it acts on this
                     part alone, never on the night's picked cocktails above it
       the ids       a copy's own is the regular menu's section's when the night leaves it free (#shots, #spirits: the
                     menu's structured data links to them), else prefixed "regular-" (#regular-cocktails: the night's
                     picked cocktails keep #cocktails and #classics); its heading's are always prefixed
                     (#regular-sig-h2); a card's and an accordion's are its slug, as on a night-less day, unless the page
                     or the night has it already: no id is ever there twice
       its chip      one in the category bar, «Редовно меню», leading to it; none for its sections
     A part that can't be made (a cocktail in it that can't be drawn) fails the whole night: guests get the regular
     menu, as for any night that can't be drawn. */
  const menu = menuBody;   // the shared part's: the menu page's menu, or null on any other page
  const own = menu && ['cocktails', 'classics', 'shots', 'spirits'].map(id => document.getElementById(id));
  if (own && own.every(Boolean)) {
    const { node } = OC;
    // the regular menu's own four sections, as the HTML has them: the page's are loading as this runs, a copy is not
    // (it is drawn as it is made), and a copy's content is always in, so it has no note saying it can't be had
    const shells = own.map(section => {
      const shell = section.cloneNode(true);
      shell.removeAttribute('aria-busy');
      shell.removeAttribute('data-oc-state');
      shell.querySelectorAll('.v2-unavail').forEach(note => note.remove());
      return shell;
    });
    /** A new copy of `shell`, its ids from `idFor` (see "the ids" above). */
    const copyOf = ({ shell, idFor }) => {
      const copy = shell.cloneNode(true);
      const named = [copy, ...copy.querySelectorAll('[id]')];
      const idOf = el => (el === copy && idFor(el.id)) || idFor(`regular-${el.id}`);
      const ids = new Map(named.map(el => [el.id, idOf(el)]));
      named.forEach(el => { const id = ids.get(el.id); if (id) el.id = id; else el.removeAttribute('id'); });
      [copy, ...copy.querySelectorAll('[aria-labelledby]')].forEach(el => {
        const id = ids.get(el.getAttribute('aria-labelledby'));
        if (id) el.setAttribute('aria-labelledby', id); else el.removeAttribute('aria-labelledby');
      });
      return copy;
    };
    const NAME = { bg: 'Редовно меню', en: 'Regular menu' };

    OC.regularMenuPart = regular => OC.baseSpirits().then(bases => ({ idFor }) => {
      const id = idFor('regular-menu'), headingId = idFor('regular-menu-h');
      const [cocktails, classics, shots, spirits] = shells.map(shell => copyOf({ shell, idFor }));
      const anyCocktail = OC.menuCocktailsIn({ section: cocktails, classicsSection: classics, idFor }).showWithFilter({ cocktails: regular.cocktails, bases });
      const anyCategory = OC.showMenuCategories({ shotsBox: shots, spiritsBox: spirits, menu: regular.categories, idFor });
      if (!anyCocktail && !anyCategory) return null;

      const heading = node({ tag: 'h2', className: 'disp h1', text: OC.t(NAME) });
      if (headingId) heading.id = headingId;
      const inner = node({ tag: 'div', className: 'inner' });
      inner.append(heading);
      const head = node({ tag: 'div', className: 'sec night-regular-head' });
      head.append(inner);
      const part = node({ tag: 'section', className: 'night-regular' });
      if (id) part.id = id;
      if (headingId) part.setAttribute('aria-labelledby', headingId);
      part.append(head, cocktails, classics, shots, spirits);
      OC.cocktailFilter({ section: cocktails, classicsSection: classics });
      return { section: part, chip: id ? OC.menuChip({ id, name: OC.t(NAME) }) : null };
    });
  }
}
// [/#59 regular menu]

})();
