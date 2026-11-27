/* Oscar Club — the admin panel (admin/index.html). The bar's staff sign in with the shared password and edit the
   content the public pages show. No framework, no third-party code. The panel speaks Bulgarian only; content is typed
   in Bulgarian and English side by side.

   The backend's address is the site's: OC_BACKEND from js/config.js, or window.OC_API set before this file runs (the
   tests point the panel at backends of their own that way, as they do the public pages; never a URL parameter).

   The session token lives in sessionStorage, so closing the tab signs out, and goes with every admin call as a Bearer
   header. When the backend refuses it (the 8-hour session is over, or the password has been changed), the panel asks
   for the password again over what is on screen, and the call that was refused goes through once signed in, so nothing
   typed is lost.

   The panel is a set of sections (Events, Venue, Categories, Cocktails), one on screen at a time, chosen in the nav.
   Each section's code sits in its own slot near the end of this file, inside its own block { … }, and uses these
   instead of making its own:
     registerSection({ id, load, clear })    load(): fetch and show what the section holds, as the admin signs in;
                                             clear(): empty it, as they sign out. id is its <section data-section>'s.
                                             Each runs on its own: one that throws or rejects is told in the console
                                             and stops no other section. An id registered twice throws
     callAsAdmin({ method, path, body })     an admin call with the session token → { status, headers, body }, never
                                             rejects. status 0: no answer (timedOut: true when none came in 10 s). On a
                                             401 it asks for the password again and sends the call once more
     codeOf(res)                             the error's code from the backend ('EVENT_NOT_FOUND', 'VALIDATION_FAILED' …)
     failureReason(status)                   the end of a sentence that says why a call didn't go through
     busy({ form, work })                    run work() with the form's submit button pressed down, its messages cleared
     markInvalid({ input, message })         one field's message, in the field's #<id>-err line (its description)
     clearMessages(form)                     every field message in the form gone
     showFieldErrors({ fields, names })      several fields' messages at once, the first wrong field focused (below)
     confirmDelete(what)                     ask before deleting `what` → true only for «Изтрий»
     $(selector)                             the first element that matches, as document.querySelector
     el(tag, className, ...children)         an element with its class ('' for none) and its children (nodes or text)
     button({ label, screenReaderText, onClick })  a quiet button: `label` on screen, `screenReaderText` added for
                                             screen readers only (which row it acts on)
     dateText(iso), weekday(iso), WEEKDAYS   '2026-11-28' → '28.11.2026', 'събота'; the weekdays, 0 = неделя
     eurosToCents(text), euros(cents)        what is typed in a euro box → whole cents, and back
   The controls the sections share (selects, time boxes, text areas, checkboxes, move up / down) are styled in
   admin.css. */
'use strict';
(() => {
  // The address and the 10-second limit are js/main.js's (OC.backend, LOAD_LIMIT), copied because the panel doesn't
  // load that file: keep the two in step
  const BACKEND = (typeof window.OC_API === 'string' ? window.OC_API : window.OC_BACKEND || '').replace(/\/+$/, '');
  const LOAD_LIMIT = 10 * 1000;
  const TOKEN_KEY = 'oc-admin-token';
  const NO_ADDRESS = 'Панелът не знае адреса на сървъра: той се записва в js/config.js.';

  const $ = sel => document.querySelector(sel);

  /* ---------- the session token ---------- */
  // sessionStorage can be refused (some private modes): the panel then keeps the token for this page load only
  let tokenInMemory = '';
  const session = {
    get() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return tokenInMemory; } },
    set(token) { tokenInMemory = token; try { sessionStorage.setItem(TOKEN_KEY, token); } catch { /* memory only */ } },
    clear() { tokenInMemory = ''; try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* memory only */ } }
  };

  /* ---------- talking to the backend ---------- */
  /**
   * One call. Resolves to { status, headers, body } and never rejects: status 0 means no answer came (no address set,
   * offline, or nothing within LOAD_LIMIT, which also sets timedOut: the backend may have done it all the same).
   */
  async function send(method, path, { body, token } = {}) {
    if (!BACKEND) return { status: 0 };
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), LOAD_LIMIT);
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const json = body === undefined ? undefined : JSON.stringify(body);
      const res = await fetch(BACKEND + path, { method, headers, body: json, signal: stop.signal });
      return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
    } catch {
      return { status: 0, timedOut: stop.signal.aborted };
    } finally {
      clearTimeout(timer);
    }
  }

  // An error's code says what went wrong, where its status may not: a 404 is a deleted event (EVENT_NOT_FOUND), or an
  // address that reaches the wrong server (ROUTE_NOT_FOUND)
  const codeOf = res => (res.body && res.body.code) || '';

  /** Why a call didn't go through, for a reason that isn't one field: the end of a sentence that says what failed. */
  function failureReason(status) {
    if (status === 401) return 'сесията изтече. Влез отново и опитай пак.';
    if (status === 0) return 'няма връзка със сървъра. Провери интернета и опитай пак.';
    return 'сървърът отказа. Опитай пак след малко.';
  }

  /** The password → { token }, or { error }: what to tell the admin. */
  async function logIn(password) {
    if (!BACKEND) return { error: NO_ADDRESS };
    const res = await send('POST', '/auth/login', { body: { password } });
    if (res.status === 200) return { token: res.body.token };
    if (res.status === 401) return { error: 'Грешна парола. Опитай пак.' };
    if (res.status === 400) return { error: 'Въведи паролата.' };
    if (res.status === 429) return { error: tooManyTries(Number(res.headers.get('Retry-After'))) };
    return { error: `Не влезе: ${failureReason(res.status)}` };
  }

  // Retry-After says how many seconds are left. It can still be missing (a backend older than the panel, or a proxy
  // that drops it), and then the panel doesn't guess a number
  function tooManyTries(seconds) {
    if (!(seconds > 0)) return 'Твърде много грешни опити. Опитай пак по-късно.';
    const minutes = Math.ceil(seconds / 60);
    return `Твърде много грешни опити. Опитай пак след ${minutes} ${minutes === 1 ? 'минута' : 'минути'}.`;
  }

  /**
   * An admin call with the session token: { method, path, body } (body, when given, is sent as JSON). When the backend
   * refuses the token (401), the admin is asked for the password over the page as it is, and the same call is sent
   * again once signed in. Only when they close that question does the 401 come back to the caller.
   */
  async function callAsAdmin({ method, path, body }) {
    for (;;) {
      const res = await send(method, path, { body, token: session.get() });
      if (res.status !== 401 || !(await signInAgain())) return res;
    }
  }

  /* ---------- signing in again, over the page ---------- */
  const again = $('#sign-in-again');
  const againForm = again.querySelector('form');
  let askingAgain = null;

  /** Ask for the password in the dialog. Resolves to true once signed in, false if the admin closes it. Calls that are
   *  refused while it is open all wait for the same answer. */
  function signInAgain() {
    if (!askingAgain) {
      askingAgain = new Promise(resolve => {
        session.clear();
        again.addEventListener('close', () => {
          // closed without signing in, a wrong password may still be typed there
          againForm.reset();
          clearMessages(againForm);
          askingAgain = null;
          resolve(Boolean(session.get()));
        }, { once: true });
        again.showModal();
      });
    }
    return askingAgain;
  }

  againForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (await signInWith(againForm)) again.close();
  });
  again.querySelector('[data-close]').addEventListener('click', () => again.close());

  /* ---------- sections ----------
     The nav links to each section by its id (#events, #venue …). While signed in, the section the address names shows
     and its link is marked as the current one; the others are hidden. The address keeps the choice, so the back button
     and a reload stay with it. With no section named, the first shows. */
  const sectionBoxes = [...document.querySelectorAll('[data-section]')];
  const navLinks = [...document.querySelectorAll('.ad-nav a')];
  let signedInOnScreen = false;

  const chosenSection = () => sectionBoxes.find(box => `#${box.id}` === location.hash) || sectionBoxes[0];

  /** Show `box` (a [data-section]) alone and mark its link; null hides them all. */
  function showSection(box) {
    sectionBoxes.forEach(b => { b.hidden = b !== box; });
    navLinks.forEach(a => {
      if (box && a.hash === `#${box.id}`) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  addEventListener('hashchange', () => { if (signedInOnScreen) showSection(chosenSection()); });

  // What each section does as the admin signs in and out, by its id
  const registered = new Map();

  /**
   * A section says how it loads what it holds and how it clears it: `load` is called as the admin signs in (and on a
   * page load with the session still open), `clear` as they sign out, so nothing of theirs stays on screen for whoever
   * uses the computer next. `id` is the section's in admin/index.html; either function may be left out. An id
   * registered twice is a mistake in the panel's code: it stops the panel as it starts, saying which.
   */
  function registerSection({ id, load = () => {}, clear = () => {} }) {
    if (!sectionBoxes.some(box => box.id === id)) throw new Error(`registerSection: no <section id="${id}" data-section>`);
    if (registered.has(id)) throw new Error(`registerSection: the section "${id}" is registered already`);
    registered.set(id, { load, clear });
  }

  /**
   * Run every section's `step` ('load' or 'clear'), each on its own: one that throws or rejects (a mistake in its code)
   * is told in the console, and stops neither the other sections nor the signing in or out around them.
   */
  function eachSection(step) {
    registered.forEach((section, id) => {
      const tell = error => console.error(`The "${id}" section failed to ${step}:`, error);
      try { Promise.resolve(section[step]()).catch(tell); } catch (error) { tell(error); }
    });
  }

  const loadSections = () => eachSection('load');
  const clearSections = () => eachSection('clear');

  /* ---------- screens ---------- */
  function showScreen(signedIn) {
    signedInOnScreen = signedIn;
    document.querySelectorAll('[data-signed-in]').forEach(el => { el.hidden = !signedIn; });
    document.querySelectorAll('[data-signed-out]').forEach(el => { el.hidden = signedIn; });
    showSection(signedIn ? chosenSection() : null);
  }

  $('#sign-in').addEventListener('submit', async e => {
    e.preventDefault();
    if (!(await signInWith(e.currentTarget))) return;
    showScreen(true);
    loadSections();
  });

  /**
   * Sign in with the password typed in `form`; resolves to true once signed in. A right password is cleared from the
   * form at once, so it never stays in the page; a wrong one stays, to be corrected.
   */
  async function signInWith(form) {
    const result = await busy({ form, work: () => logIn(form.password.value) });
    if (result.error) { markInvalid({ input: form.password, message: result.error }); return false; }
    session.set(result.token);
    form.reset();
    return true;
  }

  // Signing out leaves nothing of the session on screen for whoever uses the computer next
  $('[data-sign-out]').addEventListener('click', () => {
    session.clear();
    clearSections();
    showScreen(false);
    $('#sign-in-password').focus();
  });

  /* ---------- forms ---------- */
  /**
   * Run `work` (a promise-returning function) with the form's submit button pressed down and its messages cleared, so
   * a second press can't send it twice and an old message never stands beside a new answer.
   */
  async function busy({ form, work }) {
    const button = form.querySelector('[type="submit"]');
    clearMessages(form);
    button.disabled = true;
    try { return await work(); } finally { button.disabled = false; }
  }

  // the #<id>-err line is the field's description, so a screen reader reads the message with the field
  function markInvalid({ input, message }) {
    input.setAttribute('aria-invalid', 'true');
    document.getElementById(`${input.id}-err`).textContent = message;
  }

  function clearMessages(form) {
    form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    form.querySelectorAll('.ad-err').forEach(el => { el.textContent = ''; });
  }

  /**
   * Each wrong field's own message under it; the first of them gets the focus. `fields` maps a field's name, as the
   * backend names it in a refusal (details[].field, e.g. 'title.en'), to { input, message }; `names` lists the wrong
   * ones, in the form's order. A name `fields` doesn't hold is passed over. Returns whether any field was marked, so the
   * caller can say something of its own when none was.
   */
  function showFieldErrors({ fields, names }) {
    const wrong = names.map(name => fields[name]).filter(Boolean);
    wrong.forEach(markInvalid);   // each is { input, message }
    if (wrong.length) wrong[0].input.focus();
    return wrong.length > 0;
  }

  /**
   * Ask before deleting: the question names `what` („Винилова вечер“ (05.12.2026)), and its safe answer, «Откажи», has
   * the focus. Resolves to true only when the admin answers «Изтрий».
   */
  async function confirmDelete(what) {
    const dialog = $('#confirm-delete');
    dialog.querySelector('[data-what]').textContent = what;
    dialog.returnValue = '';
    dialog.showModal();
    // its buttons close it with their value; Escape closes it with none
    await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    return dialog.returnValue === 'delete';
  }

  /** A quiet button: `label` on screen, `screenReaderText` added for screen readers only, `onClick` what it does. */
  function button({ label, screenReaderText, onClick }) {
    const b = el('button', 'ad-quiet', label, el('span', 'vh', screenReaderText));
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  /* ---------- dates ---------- */
  // An event's date is a day on the bar's calendar ('2026-11-28'), not a moment: it is read as written, never through
  // the browser's timezone
  const dateText = iso => iso.split('-').reverse().join('.');
  const WEEKDAYS = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  const weekday = iso => {
    const [y, m, d] = iso.split('-').map(Number);
    return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  };

  /* ---------- money ---------- */
  /**
   * What the admin typed in a euro box → whole cents ('15' → 1500, '12,50' or '12.5' → 1250), with no float
   * arithmetic. Empty is null (free entry); what can't be read as euros and cents is undefined. A € sign and spaces are
   * let through, a thousands separator isn't: '1.000' could mean either.
   */
  function eurosToCents(text) {
    const typed = text.replace(/[\s€]/g, '');
    if (typed === '') return null;
    const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(typed);
    if (!m) return undefined;
    return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
  }

  /**
   * Whole cents → euros as the Bulgarian pages write them, without the sign: 1500 → '15', 1250 → '12,50'. OC.euros in
   * js/main.js writes them for the public pages, and the panel doesn't load that file: keep the two in step.
   */
  function euros(cents) {
    const rest = cents % 100;
    return `${Math.floor(cents / 100)}${rest ? `,${String(rest).padStart(2, '0')}` : ''}`;
  }

  /* ---------- events ---------- */
  const eventForm = $('#event-form');
  const fields = eventForm.elements;

  // The backend names a wrong field by its path in the body (details[].field); the panel uses the same names
  const EVENT_FIELDS = {
    date: { input: fields.date, message: 'Избери дата.' },
    title: { input: fields['title.bg'], message: 'Напиши заглавието на двата езика.' },
    'title.bg': { input: fields['title.bg'], message: 'Напиши заглавието на български.' },
    'title.en': { input: fields['title.en'], message: 'Напиши заглавието на английски.' },
    entryFee: { input: fields.entryFee, message: 'Напиши сума в евро, например 15 или 12,50, или остави празно за свободен вход.' }
  };

  // The one form adds an event, or changes the one picked from the list (its id here)
  let editing = null;

  /** Put the form in "change this event" mode with what the event holds, or back to an empty new event (null). */
  function showInForm(ev) {
    editing = ev ? ev.id : null;
    clearMessages(eventForm);
    eventForm.reset();
    if (ev) {
      fields.date.value = ev.date;
      fields['title.bg'].value = ev.title.bg;
      fields['title.en'].value = ev.title.en;
      fields.entryFee.value = ev.entryFee === null ? '' : euros(ev.entryFee);
    }
    showFormMode();
    if (ev) {
      eventForm.scrollIntoView({ block: 'start' });
      fields.date.focus();
    }
  }

  function showFormMode() {
    $('#event-form-h').textContent = editing ? 'Промяна на събитие' : 'Ново събитие';
    eventForm.querySelector('[type="submit"]').textContent = editing ? 'Запази промените' : 'Добави събитие';
    eventForm.querySelector('[data-cancel-edit]').hidden = !editing;
  }

  eventForm.querySelector('[data-cancel-edit]').addEventListener('click', () => showInForm(null));

  /**
   * The fields the panel can see are wrong without asking the backend, by the backend's names, in the form's order: so
   * the admin fixes everything in one pass. A fee that can't be read is never sent: it would have to become free entry
   * or a guess.
   */
  function fieldsToFix(fee) {
    const empty = name => fields[name].value.trim() === '';
    return [
      empty('date') && 'date',
      fee === undefined && 'entryFee',
      empty('title.bg') && 'title.bg',
      empty('title.en') && 'title.en'
    ].filter(Boolean);
  }

  eventForm.addEventListener('submit', async e => {
    e.preventDefault();
    $('#events-said').textContent = '';
    clearMessages(eventForm);
    const entryFee = eurosToCents(fields.entryFee.value);
    const toFix = fieldsToFix(entryFee);
    if (toFix.length) { showFieldErrors({ fields: EVENT_FIELDS, names: toFix }); return; }
    const body = { date: fields.date.value, title: { bg: fields['title.bg'].value, en: fields['title.en'].value }, entryFee };
    const res = await busy({
      form: eventForm,
      work: () => (editing
        ? callAsAdmin({ method: 'PUT', path: `/admin/events/${encodeURIComponent(editing)}`, body })
        : callAsAdmin({ method: 'POST', path: '/admin/events', body }))
    });
    if (res.status === 200 || res.status === 201) {
      $('#events-said').textContent = editing ? 'Промените са запазени.' : 'Събитието е добавено.';
      showInForm(null);
      loadEvents();
    } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
      showFieldErrors({ fields: EVENT_FIELDS, names: res.body.details.map(d => d.field) });
    } else if (codeOf(res) === 'EVENT_NOT_FOUND') {
      // deleted meanwhile (another tab, another phone): what was typed stays, and can be added as a new event
      editing = null;
      showFormMode();
      $('#event-form-err').textContent = 'Това събитие вече е изтрито. Написаното остава: можеш да го добавиш като ново.';
      loadEvents();
    } else if (res.timedOut) {
      // the backend may have saved it before the time ran out: the list shows whether it did, and what was typed stays
      // for a second try, so a new event isn't added twice by a blind retry
      $('#event-form-err').textContent = 'Сървърът не отговори навреме и не е ясно дали е запазено. Провери в списъка по-долу, преди да опиташ пак.';
      loadEvents();
    } else {
      $('#event-form-err').textContent = `Не е запазено: ${failureReason(res.status)}`;
    }
  });

  async function deleteEvent(ev) {
    if (!(await confirmDelete(`„${ev.title.bg}“ (${dateText(ev.date)})`))) return;
    const res = await callAsAdmin({ method: 'DELETE', path: `/admin/events/${encodeURIComponent(ev.id)}` });
    const said = $('#events-said');
    // EVENT_NOT_FOUND: it was already gone, which is what the admin wanted
    if (res.status === 204 || codeOf(res) === 'EVENT_NOT_FOUND') {
      said.textContent = 'Събитието е изтрито.';
      if (editing === ev.id) showInForm(null);
    } else {
      said.textContent = `Не е изтрито: ${failureReason(res.status)}`;
    }
    // the list is rebuilt next, taking with it the button that had the focus: the keyboard goes on from the answer
    said.focus();
    loadEvents();
  }

  /** Fetch the list and show it: upcoming first (soonest first), then past (latest first), as the backend orders it. */
  async function loadEvents() {
    const lists = $('#event-lists');
    lists.setAttribute('aria-busy', 'true');
    const res = await callAsAdmin({ method: 'GET', path: '/admin/events' });
    lists.removeAttribute('aria-busy');
    const loaded = res.status === 200;
    $('#events-load-err').textContent = loaded ? '' : `Събитията не се заредиха: ${failureReason(res.status)}`;
    $('#events-retry').hidden = loaded;
    if (!loaded) return;
    const upcoming = res.body.filter(ev => ev.upcoming);
    const past = res.body.filter(ev => !ev.upcoming);
    $('#upcoming').replaceChildren(...upcoming.map(eventRow));
    $('#past').replaceChildren(...past.map(eventRow));
    $('#no-upcoming').hidden = upcoming.length > 0;
    $('#past-group').hidden = past.length === 0;
  }

  $('#events-retry button').addEventListener('click', loadEvents);

  function eventRow(ev) {
    const en = el('span', 'ad-ev-en', ev.title.en);
    en.lang = 'en';
    // each button says which event it acts on, for a screen reader going from button to button
    const whichEvent = ` „${ev.title.bg}“, ${dateText(ev.date)}`;
    return el('li', '',
      el('span', 'ad-ev-date tnum', `${dateText(ev.date)} `, el('span', 'ad-ev-day', weekday(ev.date))),
      el('span', 'ad-ev-title', ev.title.bg, en),
      el('span', 'ad-ev-fee', ev.entryFee === null ? 'свободен вход' : `вход ${euros(ev.entryFee)} €`),
      el('span', 'ad-ev-acts',
        button({ label: 'Промени', screenReaderText: whichEvent, onClick: () => showInForm(ev) }),
        button({ label: 'Изтрий', screenReaderText: whichEvent, onClick: () => deleteEvent(ev) })));
  }

  // Signing out: the form back to a new event, the lists and the last answer gone
  function clearEvents() {
    showInForm(null);
    ['#upcoming', '#past', '#events-said'].forEach(sel => $(sel).replaceChildren());
  }

  registerSection({ id: 'events', load: loadEvents, clear: clearEvents });

  /* ---------- the later sections: each edits only between its own markers, inside its own block ---------- */

  // [#39 venue] the Venue section: opening hours, happy hour, contacts
  {
  }
  // [/#39 venue]

  // [#40 categories] the Categories section: shots, sets and spirits, and their items
  {
  }
  // [/#40 categories]

  // [#41 cocktails] the Cocktails section
  {
  }
  // [/#41 cocktails]

  /* ---------- start ---------- */
  showScreen(Boolean(session.get()));
  if (session.get()) loadSections();
  else if (!BACKEND) markInvalid({ input: $('#sign-in-password'), message: NO_ADDRESS });
})();
