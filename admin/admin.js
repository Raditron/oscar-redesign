/* Oscar Club — the admin panel (admin/index.html). The bar's staff sign in with the shared password and edit the
   content the public pages show. No framework, no third-party code. The panel speaks Bulgarian only; content is typed
   in Bulgarian and English side by side.

   The backend's address is the site's: OC_BACKEND from js/config.js, or window.OC_API set before this file runs (the
   tests point the panel at backends of their own that way, as they do the public pages; never a URL parameter).

   The session token lives in sessionStorage, so closing the tab signs out, and goes with every admin call as a Bearer
   header. A tab «Преглед» opens (#50) gets a copy of its own, which «Изход» here doesn't clear: it lasts until that tab
   is closed or the session is over. When the backend refuses it (the 8-hour session is over, or the password has been changed), the panel asks
   for the password again over what is on screen, and the call that was refused goes through once signed in, so nothing
   typed is lost.

   The panel is a set of sections (Events, Venue, Happy hour, Categories, Cocktails, Special nights), one on screen at a time,
   chosen in the nav. Cocktails keeps the base spirits too (#58), at its top: they are its cocktails' bases.
   Categories keeps the menu's Sections (#62) the same way: the parts of the menu its categories are in.
   Each section's code sits in its own slot near the end of this file, inside its own block { … }, and uses these
   instead of making its own:
     registerSection({ id, load, clear })    load(): fetch and show what the section holds, as the admin signs in;
                                             clear(): empty it, as they sign out. id is its <section data-section>'s.
                                             Each runs on its own: one that throws or rejects is told in the console
                                             and stops no other section. An id registered twice throws
     callAsAdmin({ method, path, body })     an admin call with the session token → { status, headers, body }, never
                                             rejects. status 0: no answer (timedOut: true when none came in 10 s, or
                                             60 s for a FormData upload). On a 401 it asks for the password again and
                                             sends the call once more
     codeOf(res)                             the error's code from the backend ('EVENT_NOT_FOUND', 'VALIDATION_FAILED' …)
     failureReason(status)                   the end of a sentence that says why a call didn't go through
     busy({ form, work })                    run work() with the form's submit button pressed down, its messages cleared
     markInvalid({ input, message })         one field's message, in the field's #<id>-err line (its description)
     clearMessages(form)                     every field message in the form gone
     showFieldErrors({ fields, names })      several fields' messages at once, the first wrong field focused (below)
     bilingualFields({ inputs, name, say, sayEach })  the `fields` entries of a text in both languages: `name`,
                                             `name.bg`, `name.en`, with the sentence for the whole and for each language
     confirmDelete(what)                     ask before deleting `what` → true only for «Изтрий»
     ask(dialog)                             ask in a <dialog> of the page (its form method="dialog", its safe answer
                                             autofocused) → the value of the button that closed it, '' for Escape
     $(selector)                             the first element that matches, as document.querySelector
     el(tag, className, ...children)         an element with its class ('' for none) and its children (nodes or text)
     andList(names)                          names as a sentence lists them: 'A', 'A и B', 'A, B и C'
     button({ label, screenReaderText, onClick })  a quiet button: `label` on screen, `screenReaderText` added for
                                             screen readers only (which row it acts on)
     dateText(iso), weekday(iso), WEEKDAYS   '2026-11-28' → '28.11.2026', 'събота'; the weekdays, 0 = неделя
     eurosToCents(text), euros(cents)        what is typed in a euro box → whole cents, and back
     NOT_SURE_SAVED                          what to say of a save that got no answer in time
     SLUG, slugOf(name)                      the backend's rule for a slug; a name as one ('Blue’s’our' → 'bluesour')
     slugFollows({ name, slug })             a slug box filled from a name box until the admin types one → keep(yes),
                                             to call as the form opens: true for one being changed, false for a new one
     options({ select, list })               a select's options, from [[value, label]] in their order
     moveButton({ direction, name, disabled, onClick })  an up or down arrow for a row of a list in the bar's order
     focusArrow({ row, by })                 after a move, the focus to the same arrow at the row's new place
     savePositions({ order, save })          each of a list saved at its place in `order`, from 1, where it changed
     orderSentence({ failed, saved, what })  what to say of that: `what` ('Подредбата') saved, partly saved or not
     moveInOrder({ list, one, by, lock, save, said, what, reload, rowOf, elseFocus })  a row of a list in the bar's
                                             order moved, saved, said, reloaded, the focus kept on its arrows
     moveInList({ list, one, by, show, rowAt })  a row of a list in a form moved up (-1) or down (1), drawn again,
                                             the focus kept on its arrows
     removeFromList({ list, one, show, focusAt, none })  a row of a list in a form taken out, drawn again, the focus
                                             on the row now in its place, or on `none` once the list is empty
     rowControls({ removeLabel, move, remove })  a list row's <legend>, up / down arrows and remove button: returns
                                             them with name({ legend, name }) and place({ index, count })
     inputField({ id, label, value, lang, inputMode, hint, onInput })  a list row's text box with its label and error
                                             line → { field, input }
     uploadBody({ details, file, alt })      details with a photo, as one form upload (FormData) for callAsAdmin
     photoThumbnail({ input, img, current, withPhoto })  a photo's file box and its thumbnail: the file chosen, or
                                             else the photo the item has; returns show(), to call when the form takes
                                             another
     uploadRefusal({ res, words })           what to say under the file box of an upload the backend refused, or ''
     menuItemsEditor({ list, addButton, idPrefix })  the rows of a list of MenuItems in a form (a Category's items; a
                                             Special night's own group's): show(items), body(), toFix(path),
                                             fields(path), showOnSite(id), forgetIds()
     bothOrNone(pair), missingHalf({ pair, prefix })  a text in both languages or null when both are empty; the empty
                                             half of a pair typed in one language only, by its name, or false
   The controls the sections share (selects, time boxes, text areas, checkboxes, move up / down) are styled in
   admin.css. */
'use strict';
(() => {
  // The address and the 10-second limit are js/main.js's (OC.backend, LOAD_LIMIT), copied because the panel doesn't
  // load that file: keep the two in step
  const BACKEND = (typeof window.OC_API === 'string' ? window.OC_API : window.OC_BACKEND || '').replace(/\/+$/, '');
  const LOAD_LIMIT = 10 * 1000;
  // a photo upload (#41) is up to 10 MB, which a phone on a slow connection can take a while to send
  const UPLOAD_LIMIT = 60 * 1000;
  // where the Session is kept in sessionStorage; js/main.js reads it there too, to preview a Special night (#50): keep
  // the two in step (the tests read it from here)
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
   * offline, or nothing within LOAD_LIMIT, UPLOAD_LIMIT for an upload, which also sets timedOut: the backend may have
   * done it all the same).
   */
  async function send(method, path, { body, token } = {}) {
    if (!BACKEND) return { status: 0 };
    // a FormData (a photo upload, #41) goes as it is, with the type the browser gives it; any other body as JSON
    const isUpload = body instanceof FormData;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), isUpload ? UPLOAD_LIMIT : LOAD_LIMIT);
    const headers = {};
    if (body !== undefined && !isUpload) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const sent = body === undefined || isUpload ? body : JSON.stringify(body);
      const res = await fetch(BACKEND + path, { method, headers, body: sent, signal: stop.signal });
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
   * An admin call with the session token: { method, path, body } (body, when given, is sent as JSON; a FormData as the
   * upload it is). When the backend refuses the token (401), the admin is asked for the password over the page as it
   * is, and the same call is sent again once signed in. Only when they close that question does the 401 come back to
   * the caller.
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

  // how a message names one language of a text
  const LANGS = { bg: 'на български', en: 'на английски' };
  /**
   * The `fields` entries (for showFieldErrors) of a text in both languages, by the names the backend gives it: `name`
   * for the whole text, on its Bulgarian box, and `name.bg`, `name.en` for one language, each on its own box in `inputs`
   * (a form's elements). `say` is the sentence for the whole text; `sayEach(lang)` the one for a language, `lang`
   * being 'на български' or 'на английски'. A text of a list's row gives `at` too, its row's place in the body
   * ('menu.ownGroups.0'): the names then start with it, and `inputs` are the row's boxes, by the text's own names.
   */
  function bilingualFields({ inputs, name, at, say, sayEach }) {
    const path = at ? `${at}.${name}` : name;
    return {
      [path]: { input: inputs[`${name}.bg`], message: say },
      [`${path}.bg`]: { input: inputs[`${name}.bg`], message: sayEach(LANGS.bg) },
      [`${path}.en`]: { input: inputs[`${name}.en`], message: sayEach(LANGS.en) }
    };
  }

  /**
   * Ask in `dialog`, one of the page's <dialog>s: its form closes it (method="dialog"), and its safe answer has the
   * focus (autofocus). Resolves to the value of the button that closed it, or '' when Escape did.
   */
  async function ask(dialog) {
    dialog.returnValue = '';
    dialog.showModal();
    // its buttons close it with their value; Escape closes it with none
    await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    return dialog.returnValue;
  }

  /**
   * Ask before deleting: the question names `what` („Винилова вечер“ (05.12.2026)), and its safe answer, «Откажи», has
   * the focus. Resolves to true only when the admin answers «Изтрий».
   */
  async function confirmDelete(what) {
    const dialog = $('#confirm-delete');
    dialog.querySelector('[data-what]').textContent = what;
    return (await ask(dialog)) === 'delete';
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

  // names joined as a sentence lists them: 'Tarator', 'Tarator и Machree', 'Tarator, Machree и Mucho Bien'
  const andList = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}` : names.join(''));

  /* ---------- a photo with its details (a Cocktail's photo, #41; a Special night's Banner, #47) ---------- */
  /** The details with a photo, as one form upload: the details as JSON text, the file, and its alt text in both languages. */
  function uploadBody({ details, file, alt }) {
    const body = new FormData();
    body.append('details', JSON.stringify(details));
    body.append('file', file);
    body.append('alt.bg', alt.bg);
    body.append('alt.en', alt.en);
    return body;
  }

  /**
   * A photo's file box and its thumbnail: `img` shows the file chosen in `input`, or else the photo the item in the form
   * has (`current()`: its { path } as the backend gives it, or nothing). While there is neither, the thumbnail's <figure>
   * and `withPhoto` (what only a photo needs: its alt text) are hidden. Choosing a file shows it; returns show(), to
   * call whenever the form takes another item.
   */
  function photoThumbnail({ input, img, current, withPhoto }) {
    let chosenUrl = '';
    function show() {
      if (chosenUrl) { URL.revokeObjectURL(chosenUrl); chosenUrl = ''; }
      const file = input.files[0];
      if (file) chosenUrl = URL.createObjectURL(file);
      const photo = current();
      const src = chosenUrl || (photo ? `${BACKEND}/${photo.path}` : '');
      if (src) img.src = src; else img.removeAttribute('src');
      img.closest('figure').hidden = !src;
      withPhoto.hidden = !src;   // the words for a photo, with the photo
    }
    input.addEventListener('change', show);
    return show;
  }

  /**
   * What to say under a photo's file box when the backend refused the upload itself (not a JPEG, PNG or WebP; over
   * 10 MB), or '' for any other answer. `words` say it of the photo: { it: 'Снимката', smaller: 'по-малка' }.
   */
  function uploadRefusal({ res, words: { it, smaller } }) {
    const code = codeOf(res);
    if (code === 'UNSUPPORTED_PHOTO') return `${it} трябва да е JPEG, PNG или WebP.`;
    if (code === 'PHOTO_TOO_LARGE') return `${it} е над 10 MB. Избери ${smaller}.`;
    return '';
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
   * js/main.js writes them for the public pages, and the panel doesn't load that file: keep the two in step. Null is
   * the one difference: OC.euros writes it '—', while here each caller shows it its own way (an empty price box,
   * «свободен вход») and never passes it in.
   */
  function euros(cents) {
    const rest = cents % 100;
    return `${Math.floor(cents / 100)}${rest ? `,${String(rest).padStart(2, '0')}` : ''}`;
  }

  /* ---------- what a save can't tell ---------- */
  // a save that got no answer in time (timedOut) may still have gone through: the admin checks the list before trying again
  const NOT_SURE_SAVED = 'Сървърът не отговори навреме и не е ясно дали е запазено. Провери в списъка по-долу, преди да опиташ пак.';

  /* ---------- addresses in the menu ---------- */
  // the backend's rule for a slug (backend/src/domain/shared/slug.ts)
  const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  // a name as a slug: 'Negroni Bianco' → 'negroni-bianco', 'Blue’s’our' → 'bluesour', 'Crème' → 'creme'
  const slugOf = name => name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  /**
   * A slug box that fills itself from a name box as the name is typed, until the admin types a slug of their own.
   * Returns keep(yes): a form calls it as it opens, keep(true) for one being changed (its slug stays as it is: links
   * lead to it), keep(false) for a new one.
   */
  function slugFollows({ name, slug }) {
    let typed = false;
    name.addEventListener('input', () => { if (!typed) slug.value = slugOf(name.value); });
    slug.addEventListener('input', () => { typed = slug.value !== ''; });
    return yes => { typed = yes; };
  }

  /* ---------- a select's options ---------- */
  // `list` is [[value, label]], in its order
  const options = ({ select, list }) => select.replaceChildren(...list.map(([value, label]) => Object.assign(el('option', '', label), { value })));

  /* ---------- lists in the bar's order: the up and down arrows, and the places they save ---------- */
  // what an arrow says to a screen reader: "По-нагоре: „Adios“"
  const arrowWords = ({ direction, name }) => `${direction === 'up' ? 'По-нагоре' : 'По-надолу'}: „${name}“`;
  /** An up or down arrow (direction 'up' | 'down') for the row of `name`. */
  function moveButton({ direction, name, disabled, onClick }) {
    const b = el('button', `ad-move is-${direction}`, el('span', 'vh', arrowWords({ direction, name })));
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }
  /**
   * After a move by -1 (up) or 1 (down), the focus goes to the same arrow in `row`, the moved one at its new place. At
   * an end of the list that arrow is off, so the focus goes to the other one. False when neither can take it (no row,
   * or both arrows off), for the caller to put the focus somewhere else.
   */
  function focusArrow({ row, by }) {
    if (!row) return false;
    const [up, down] = row.querySelectorAll('.ad-move');
    const arrow = [by < 0 ? up : down, by < 0 ? down : up].find(b => b && !b.disabled);
    if (arrow) arrow.focus();
    return Boolean(arrow);
  }
  /**
   * Give each of `order` (one list, as it should be) its place there as its position, counted from 1, saving in turn,
   * with save({ item, position }), every one whose position isn't that already. No two then share a position: the
   * backend would put those that do in an order of its own. Stops at the first call that fails. Resolves to
   * { failed: that call, or null; saved: how many were saved before it }.
   */
  async function savePositions({ order, save }) {
    let saved = 0;
    for (const [i, item] of order.entries()) {
      if (item.position === i + 1) continue;
      const res = await save({ item, position: i + 1 });
      if (res.status !== 200) return { failed: res, saved };
      saved += 1;
    }
    return { failed: null, saved };
  }
  /**
   * What to say of a list's new order, from what savePositions resolved to: `what` ('Подредбата') saved, not saved, or
   * partly saved, when a call failed after one was saved: the list then shows the order half done.
   */
  function orderSentence({ failed, saved, what }) {
    return !failed ? `${what} е запазена.`
      : saved ? `${what} може да е запазена само отчасти: ${failureReason(failed.status)}`
        : `${what} не е запазена: ${failureReason(failed.status)}`;
  }
  /**
   * Move `one` by -1 (up) or 1 (down) in `list` (one list in the bar's order, as last loaded; left as it is). Each one
   * whose place changed is saved in turn, with save(item at its new position); as everywhere in the panel, the last
   * save wins. `said` then says how it went (orderSentence, with `what`), reload() fetches the list again, and the focus
   * goes to the same arrow in the row rowOf() finds, at its new place, or else to `elseFocus`, if given. At an end of the
   * list, or while `lock.busy` (another save of the list), nothing: the arrows wait till the list is reloaded.
   */
  async function moveInOrder({ list, one, by, lock, save, said, what, reload, rowOf, elseFocus = null }) {
    const order = [...list];
    const from = order.indexOf(one), to = from + by;
    if (lock.busy || from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    lock.busy = true;
    said.textContent = '';
    const { failed, saved } = await savePositions({ order, save: ({ item, position }) => save({ ...item, position }) });
    said.textContent = orderSentence({ failed, saved, what });
    await reload();
    lock.busy = false;
    if (!focusArrow({ row: rowOf(), by }) && elseFocus) elseFocus.focus();
  }

  /* ---------- a list's rows in a form, moved and removed: MenuItems, a Special night's Own groups and picks ---------- */
  /**
   * Move `one` by -1 (up) or 1 (down) in `list`, an array in the form's order; at an end of it, nothing. `show()` then
   * draws the list again, and the focus goes to the moved one's arrows, in the row `rowAt(index)` gives at its new place.
   */
  function moveInList({ list, one, by, show, rowAt }) {
    const from = list.indexOf(one), to = from + by;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    show();
    focusArrow({ row: rowAt(to), by });
  }

  /**
   * Take `one` out of `list`, an array in the form's order. `show()` then draws the list again, and the focus goes to
   * what `focusAt(index)` gives for the one now in its place (the one before, when it was the last), or to `none` once
   * the list is empty.
   */
  function removeFromList({ list, one, show, focusAt, none }) {
    const at = list.indexOf(one);
    list.splice(at, 1);
    show();
    (list.length ? focusAt(Math.min(at, list.length - 1)) : none).focus();
  }

  /**
   * What names a row of a list in a form, and moves and removes it: its <legend>, its up and down arrows and its remove
   * button (`removeLabel` on screen), each saying for a screen reader which row it is. `move(by)` and `remove()` do the
   * work. Returns those, and:
   *   name({ legend, name })   the legend's words, and the row's name in what the buttons say ("По-нагоре: „Adios“")
   *   place({ index, count })  each arrow off at its end of the list
   */
  function rowControls({ removeLabel, move, remove }) {
    const legend = el('legend', 'ad-item-h');
    const up = moveButton({ direction: 'up', name: '', disabled: true, onClick: () => move(-1) });
    const down = moveButton({ direction: 'down', name: '', disabled: true, onClick: () => move(1) });
    const removeButton = button({ label: removeLabel, screenReaderText: '', onClick: remove });
    return {
      legend, up, down, removeButton,
      name({ legend: words, name }) {
        legend.textContent = words;
        up.firstChild.textContent = arrowWords({ direction: 'up', name });
        down.firstChild.textContent = arrowWords({ direction: 'down', name });
        removeButton.lastChild.textContent = ` „${name}“`;
      },
      place({ index, count }) {
        up.disabled = index === 0;
        down.disabled = index === count - 1;
      }
    };
  }

  /**
   * A text box of a list's row, with its label (text, or several parts) and its error line: `id` is the box's, its
   * error line's is `${id}-err`, and `hint` the id of a hint it is described by too, if any. `onInput(value)` hears each
   * change. Returns { field, input }: the <div class="ad-field"> to place, and the box.
   */
  function inputField({ id, label, value, lang, inputMode, hint, onInput }) {
    const input = el('input', '');
    input.id = id;
    input.value = value;
    input.autocomplete = 'off';
    if (lang) input.lang = lang;
    if (inputMode) input.inputMode = inputMode;
    input.setAttribute('aria-describedby', [hint, `${id}-err`].filter(Boolean).join(' '));
    input.addEventListener('input', () => onInput(input.value));
    const tag = el('label', '', ...[].concat(label));
    tag.htmlFor = id;
    const err = el('p', 'ad-err');
    err.id = `${id}-err`;
    return { field: el('div', 'ad-field', tag, input, err), input };
  }

  /* ---------- a list of MenuItems in a form: a Category's items (#40), a Special night's Own group's (#48) ---------- */
  // a text in both languages, or null when both are left empty (a note, a serving size)
  const bothOrNone = ({ bg, en }) => (bg.trim() === '' && en.trim() === '' ? null : { bg, en });
  // of a pair given in one language only, the empty one, by its name under `prefix` ('servingSize.en'); false otherwise
  const missingHalf = ({ pair, prefix }) => (pair.bg.trim() === '') !== (pair.en.trim() === '') && `${prefix}.${pair.bg.trim() === '' ? 'bg' : 'en'}`;

  /**
   * The rows of a list of MenuItems in a form, each a group of fields named by its place and Bulgarian name ("3. Adios"):
   * the name and the note in both languages, the price, «Скрит от сайта», the up and down arrows and «Премахни». `list`
   * is the <ol> they go in; `addButton` the «Добави ред» that adds an empty one at the end; `idPrefix` keeps their ids
   * apart from every other list's on the page. Returns:
   *   show(items)      the rows for these items, as the backend gives them ([] for none)
   *   body()           the items as the backend takes them: [{ id, name, note, price, hidden }], a new one with id null
   *   toFix(path)      the backend's names of the fields the panel can see are wrong, in the form's order, under `path`
   *                    (the list's own name in the body: 'items', 'menu.ownGroups.0.items'). A price that can't be read
   *                    is one: it is never sent, as it would have to become "unconfirmed" or a guess
   *   fields(path)     what to say next to each field, by those names, for showFieldErrors
   *   showOnSite(id)   the item with that id no longer hidden
   *   forgetIds()      every item made new (its id null): what was typed goes as new, its own having been deleted
   */
  function menuItemsEditor({ list, addButton, idPrefix }) {
    let items = [];             // { key, id, name: { bg, en }, note: { bg, en }, price (as typed), hidden }
    let inputs = new Map();     // key → that item's inputs, by the field's name ('name.bg', 'price' …)
    let nextKey = 0;

    const draftOf = item => ({
      key: nextKey++,
      id: item ? item.id : null,
      name: item ? { ...item.name } : { bg: '', en: '' },
      note: item && item.note ? { ...item.note } : { bg: '', en: '' },
      price: item && item.price !== null ? euros(item.price) : '',
      hidden: item ? item.hidden : false
    });
    const itemName = draft => draft.name.bg.trim() || 'нов ред';

    /** One item's fields, in a group named by its place and Bulgarian name ("3. Adios"). */
    function itemRow({ draft, index }) {
      const own = {};
      const field = ({ name, ...box }) => {
        const { field: placed, input } = inputField({ id: `${idPrefix}-${draft.key}-${name.replace('.', '-')}`, ...box });
        own[name] = input;
        return placed;
      };
      const controls = rowControls({
        removeLabel: 'Премахни',
        move: by => moveInList({ list: items, one: draft, by, show: render, rowAt: at => list.children[at] }),
        remove: () => removeFromList({ list: items, one: draft, show: render, focusAt: at => list.children[at].querySelector('input'), none: addButton })
      });
      // what names the item for a screen reader follows its Bulgarian name as it is typed
      const renamed = () => controls.name({ legend: `${index + 1}. ${itemName(draft)}`, name: itemName(draft) });
      renamed();
      controls.place({ index, count: items.length });
      const hidden = el('input', '');
      hidden.type = 'checkbox';
      hidden.checked = draft.hidden;
      hidden.addEventListener('change', () => { draft.hidden = hidden.checked; });
      inputs.set(draft.key, own);
      return el('li', '', el('fieldset', 'ad-item', controls.legend,
        el('div', 'ad-grid',
          field({ name: 'name.bg', label: 'Име на български', value: draft.name.bg, onInput: v => { draft.name.bg = v; renamed(); } }),
          field({ name: 'name.en', label: 'Име на английски', value: draft.name.en, lang: 'en', onInput: v => { draft.name.en = v; } }),
          field({ name: 'note.bg', label: 'Бележка на български', value: draft.note.bg, onInput: v => { draft.note.bg = v; } }),
          field({ name: 'note.en', label: 'Бележка на английски', value: draft.note.en, lang: 'en', onInput: v => { draft.note.en = v; } })),
        el('div', 'ad-item-end',
          field({ name: 'price', label: 'Цена, €', value: draft.price, inputMode: 'decimal', onInput: v => { draft.price = v; } }),
          el('label', 'ad-check', hidden, ' Скрит от сайта'),
          el('span', 'ad-moves', controls.up, controls.down),
          controls.removeButton)));
    }

    function render() {
      inputs = new Map();
      list.replaceChildren(...items.map((draft, index) => itemRow({ draft, index })));
    }

    addButton.addEventListener('click', () => {
      items.push(draftOf(null));
      render();
      list.lastElementChild.querySelector('input').focus();
    });

    return {
      show(loaded) { items = loaded.map(draftOf); render(); },
      body: () => items.map(draft => ({
        id: draft.id, name: { ...draft.name }, note: bothOrNone(draft.note), price: eurosToCents(draft.price), hidden: draft.hidden
      })),
      toFix: path => items.flatMap((draft, i) => [
        draft.name.bg.trim() === '' && `${path}.${i}.name.bg`,
        draft.name.en.trim() === '' && `${path}.${i}.name.en`,
        missingHalf({ pair: draft.note, prefix: `${path}.${i}.note` }),
        eurosToCents(draft.price) === undefined && `${path}.${i}.price`
      ]).filter(Boolean),
      fields(path) {
        const fields = {};
        items.forEach((draft, i) => {
          const own = inputs.get(draft.key);
          const at = `${path}.${i}`;
          const note = 'Напиши бележката на двата езика, или остави и двете празни.';
          Object.assign(fields, {
            [at]: { input: own['name.bg'], message: 'Напиши реда: името на двата езика и цената.' },
            [`${at}.id`]: { input: own['name.bg'], message: 'Този ред е изтрит междувременно. Откажи промяната и опитай пак.' },
            [`${at}.price`]: { input: own.price, message: 'Напиши цена в евро, например 3 или 4,50, или остави празно, докато не е потвърдена.' }
          },
          bilingualFields({ inputs: own, at, name: 'name', say: 'Напиши името на двата езика.', sayEach: lang => `Напиши името ${lang}.` }),
          bilingualFields({ inputs: own, at, name: 'note', say: note, sayEach: () => note }));
        });
        return fields;
      },
      showOnSite(id) { items.filter(draft => draft.id === id).forEach(draft => { draft.hidden = false; }); render(); },
      forgetIds() { items.forEach(draft => { draft.id = null; }); }
    };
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

  // [#39 venue] the Venue section: opening hours and contacts (the happy hour has a section of its own since #67)
  {
    // (#48 added aria-busy on the form while it loads, so a test, or a screen reader, knows when the section is ready)
    /* One form for the bar's venue settings, as GET /admin/venue-settings gives them and PUT replaces them whole:
       weeklySchedule { monday: { opensAt, closesAt } or null when closed, … }, contacts { reservationPhone, generalEmail, eventsEmail, eventsPhone, address { bg, en }, mapsUrl,
       instagramHandle, facebookUrl }. Each field is named by its path in that body, the way the backend names a field
       it refuses, so a refusal lands next to its field. */
    const form = $('#venue-form');
    const field = name => form.elements[name];
    const said = $('#venue-said');
    const DAYS = [['monday', 'Понеделник'], ['tuesday', 'Вторник'], ['wednesday', 'Сряда'], ['thursday', 'Четвъртък'],
      ['friday', 'Петък'], ['saturday', 'Събота'], ['sunday', 'Неделя']];
    // The contacts, each by its path under `contacts` in the body, with what to say next to it when it is wrong
    const PHONE = 'Напиши телефона с кода на държавата, например +359 899 666 633.';
    const LINK = 'Постави целия линк: започва с https://.';
    const CONTACTS = {
      reservationPhone: PHONE,
      generalEmail: 'Напиши имейл адрес, например oscarclub.sf@gmail.com.',
      eventsEmail: 'Напиши имейл адрес, например events@oscarclubsofia.com.',
      eventsPhone: PHONE,
      'address.bg': 'Напиши адреса на български: улица, пощенски код и град, например ул. „Славянска“ 15, 1000 София.',
      'address.en': 'Напиши адреса на английски: улица, пощенски код и град, например 15 Slavyanska St, 1000 Sofia.',
      mapsUrl: LINK,
      instagramHandle: 'Напиши само името в Instagram, без @ и без линк, например oscarclub_official.',
      facebookUrl: LINK
    };
    const CONTACT_PATHS = Object.keys(CONTACTS);

    /** A weekday's row: its name, when it opens and closes, and «Затворено», which sets the two times aside. */
    function dayRow({ key, name }) {
      const timeField = ({ part, label }) => {
        const input = el('input');
        Object.assign(input, { type: 'time', id: `vd-${key}-${part}`, name: `weeklySchedule.${key}.${part}` });
        input.setAttribute('aria-describedby', `${input.id}-err`);
        const caption = el('label', '', label);
        caption.htmlFor = input.id;
        return el('div', 'ad-field', caption, input, Object.assign(el('p', 'ad-err'), { id: `${input.id}-err` }));
      };
      const closed = Object.assign(el('input'), { type: 'checkbox', name: `weeklySchedule.${key}.closed` });
      closed.addEventListener('change', () => showClosed(key));
      const row = el('div', 'ad-day',
        Object.assign(el('span', 'ad-day-name', name), { id: `vd-${key}` }),
        timeField({ part: 'opensAt', label: 'Отваря' }),
        timeField({ part: 'closesAt', label: 'Затваря' }),
        el('label', 'ad-check', closed, ' Затворено'));
      row.setAttribute('role', 'group');
      row.setAttribute('aria-labelledby', `vd-${key}`);
      return row;
    }
    $('#venue-week').append(...DAYS.map(([key, name]) => dayRow({ key, name })));

    // a closed day's times stay as they were, out of use, so unticking «Затворено» brings them back
    function showClosed(key) {
      const closed = field(`weeklySchedule.${key}.closed`).checked;
      ['opensAt', 'closesAt'].forEach(part => { field(`weeklySchedule.${key}.${part}`).disabled = closed; });
    }

    // What to say next to each field, by its name (the backend's). A day's own name is for a day that opens and
    // closes at the same time
    const FIELDS = {};
    const explainField = ({ name, text, input = field(name) }) => { FIELDS[name] = { input, message: text }; };
    DAYS.forEach(([key]) => {
      explainField({ name: `weeklySchedule.${key}.opensAt`, text: 'Напиши часа, в който отваря, например 18:00.' });
      explainField({ name: `weeklySchedule.${key}.closesAt`, text: 'Напиши часа, в който затваря, например 03:00.' });
      explainField({ name: `weeklySchedule.${key}`, text: 'Отваря и затваря в един и същи час. Ако денят е почивен, отбележи „Затворено“.', input: field(`weeklySchedule.${key}.opensAt`) });
    });
    explainField({ name: 'contacts.address', text: 'Напиши адреса на двата езика.', input: field('contacts.address.bg') });
    CONTACT_PATHS.forEach(path => explainField({ name: `contacts.${path}`, text: CONTACTS[path] }));

    const valueOf = name => field(name).value.trim();
    const isClosed = key => field(`weeklySchedule.${key}.closed`).checked;

    /** Put the venue settings in the form; null empties it (none saved yet, or signing out). */
    function showVenue(venue) {
      form.reset();
      DAYS.forEach(([key]) => {
        const hours = venue && venue.weeklySchedule[key];
        field(`weeklySchedule.${key}.closed`).checked = Boolean(venue) && hours === null;
        field(`weeklySchedule.${key}.opensAt`).value = hours ? hours.opensAt : '';
        field(`weeklySchedule.${key}.closesAt`).value = hours ? hours.closesAt : '';
        showClosed(key);
      });
      if (!venue) return;
      // 'address.bg' → venue.contacts.address.bg
      CONTACT_PATHS.forEach(path => { field(`contacts.${path}`).value = path.split('.').reduce((o, k) => o[k], venue.contacts); });
    }

    // An address the site can take apart: "<street>, <postcode> <city>". The site cuts it at the last ", " and reads a
    // postcode that starts with a figure, then the city (js/main.js, [#39 venue]); the backend checks it the same way
    // (addressLine, backend/src/domain/venue-settings/contacts.ts)
    const isAddress = text => {
      const cut = text.lastIndexOf(', ');
      return cut > 0 && /^\d\S*\s+\S/.test(text.slice(cut + 2));
    };

    /** What is wrong without asking the backend, by the backend's names, in the form's order: so all of it is fixed in one pass. */
    function fieldsToFix() {
      const empty = name => valueOf(name) === '' && name;
      const notAnAddress = name => !isAddress(valueOf(name)) && name;
      return [
        ...DAYS.flatMap(([key]) => (isClosed(key) ? [] : [empty(`weeklySchedule.${key}.opensAt`), empty(`weeklySchedule.${key}.closesAt`)])),
        ...CONTACT_PATHS.map(path => (path.startsWith('address.') ? notAnAddress : empty)(`contacts.${path}`))
      ].filter(Boolean);
    }

    function venueFromForm() {
      const times = key => ({ opensAt: valueOf(`weeklySchedule.${key}.opensAt`), closesAt: valueOf(`weeklySchedule.${key}.closesAt`) });
      // each contact's value at its path: 'address.bg' → contacts.address.bg
      const contacts = {};
      CONTACT_PATHS.forEach(path => {
        const keys = path.split('.'), last = keys.pop();
        keys.reduce((o, k) => (o[k] = o[k] || {}), contacts)[last] = valueOf(`contacts.${path}`);
      });
      return {
        weeklySchedule: Object.fromEntries(DAYS.map(([key]) => [key, isClosed(key) ? null : times(key)])),
        contacts
      };
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      said.textContent = '';
      clearMessages(form);
      const toFix = fieldsToFix();
      if (toFix.length) { showFieldErrors({ fields: FIELDS, names: toFix }); return; }
      const res = await busy({ form, work: () => callAsAdmin({ method: 'PUT', path: '/admin/venue-settings', body: venueFromForm() }) });
      const formSays = text => { $('#venue-form-err').textContent = text; };
      if (res.status === 200) {
        showVenue(res.body);
        said.textContent = 'Промените са запазени. Сайтът ги показва от следващото отваряне на страница.';
      } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
        if (!showFieldErrors({ fields: FIELDS, names: res.body.details.map(d => d.field) })) formSays(`Не е запазено: ${failureReason(400)}`);
      } else if (res.timedOut) {
        // it may have been saved before the time ran out; what was typed stays for a second try
        formSays('Сървърът не отговори навреме и не е ясно дали е запазено. Опитай пак: записът замества всичко наведнъж.');
      } else {
        formSays(`Не е запазено: ${failureReason(res.status)}`);
      }
    });

    /** Fetch the venue settings and show them. None saved yet (404 VENUE_SETTINGS_NOT_FOUND): an empty form to fill. */
    async function loadVenue() {
      // out of sight until it holds what the bar keeps: what is typed before then would be written over, and a form
      // left empty by a failed load would replace the bar's details with whatever is typed into it
      form.hidden = true;
      form.setAttribute('aria-busy', 'true');
      const res = await callAsAdmin({ method: 'GET', path: '/admin/venue-settings' });
      form.removeAttribute('aria-busy');
      const none = codeOf(res) === 'VENUE_SETTINGS_NOT_FOUND';
      const loaded = res.status === 200 || none;
      $('#venue-load-err').textContent = loaded ? '' : `Данните за заведението не се заредиха: ${failureReason(res.status)}`;
      $('#venue-retry').hidden = loaded;
      form.hidden = !loaded;
      if (!loaded) return;
      showVenue(none ? null : res.body);
      said.textContent = none ? 'Още няма записани данни за заведението: попълни всичко и запази.' : '';
    }

    $('#venue-retry button').addEventListener('click', loadVenue);

    // Signing out: an empty form, no answer left on screen
    function clearVenue() {
      showVenue(null);
      clearMessages(form);
      said.textContent = '';
    }

    registerSection({ id: 'venue', load: loadVenue, clear: clearVenue });
  }
  // [/#39 venue]

  // [#67 happy hour] the Happy hour section: the switch, each weekday's window, the main percentage, the note, and a
  // percentage per category and per drink
  {
    /* One form for GET /admin/happy-hour and PUT /admin/happy-hour, which replaces it whole:
         { on, week: { monday: { from, to } or null for a night with none, … all seven },
           discountPercent: 1–100, note: { bg, en } or null,
           categories: { signature | classic | <a Category's id>: 0–100 }, drinks: { <a Cocktail's or an item's id>: 0–100 } }
       Each field is named by its path in that body, the way the backend names a field it refuses (week.friday.from,
       discountPercent, note.bg, categories.<id>, drinks.<id>), so a refusal lands next to its field. A percentage left
       empty is no key: it follows the level above (a drink its category, a category the main one); 0 leaves it out.
       The groups of drinks are drawn from the bar's menu as last loaded: GET /admin/sections, /admin/categories and
       /admin/cocktails (every cocktail, hidden ones too, which keep their percentage). All of it is fetched when the
       admin comes to this section (as they sign in, if the address names it), and the menu again each time they come
       back, so a drink added meanwhile is there; what was typed stays. Nothing is fetched for a section that is never
       opened. The soft warnings by a night
       whose window falls where the bar is closed come from GET /admin/venue-settings: they never stop a save. */
    const form = $('#happy-hour-form');
    const said = $('#happy-hour-said');
    const formErr = $('#happy-hour-form-err');
    const onBox = $('#hh-on');
    const mainBox = $('#hh-main');
    const noteBox = { 'note.bg': $('#hh-note-bg'), 'note.en': $('#hh-note-en') };
    const groupsBox = $('#hh-groups');
    const DAYS = [['monday', 'Понеделник'], ['tuesday', 'Вторник'], ['wednesday', 'Сряда'], ['thursday', 'Четвъртък'],
      ['friday', 'Петък'], ['saturday', 'Събота'], ['sunday', 'Неделя']];

    const MAIN_SAYS = 'Напиши отстъпката като цяло число от 1 до 100.';
    const OVERRIDE_SAYS = 'Напиши цяло число от 0 до 100 или остави празно. 0 = не участва.';
    const WINDOW_SAYS = 'Началото трябва да е преди края. Час преди 12:00 е след полунощ: 18:00–20:00 и 23:00–01:00 са наред, 10:00–12:00 не е.';
    const SAVED = 'Промените са запазени. Сайтът ги показва от следващото отваряне на страница.';

    /* ---- the week ---- */
    const dayBoxes = {};   // a weekday's key → { has, from, to, warn }

    /** A weekday's row: its name, «Има happy hour», its two times (set aside while it has none), and a soft warning. */
    function dayRow({ key, name }) {
      const timeField = ({ part, label }) => {
        const input = el('input');
        Object.assign(input, { type: 'time', id: `hh-${key}-${part}`, name: `week.${key}.${part}` });
        input.setAttribute('aria-describedby', `${input.id}-err`);
        const caption = el('label', '', label);
        caption.htmlFor = input.id;
        return { input, field: el('div', 'ad-field', caption, input, Object.assign(el('p', 'ad-err'), { id: `${input.id}-err` })) };
      };
      const from = timeField({ part: 'from', label: 'От' });
      const to = timeField({ part: 'to', label: 'До' });
      const has = Object.assign(el('input'), { type: 'checkbox', id: `hh-${key}-has`, name: `week.${key}` });
      const warn = Object.assign(el('p', 'ad-hint ad-hh-warn'), { id: `hh-${key}-warn` });
      dayBoxes[key] = { has, from: from.input, to: to.input, warn };
      has.addEventListener('change', () => { showHas(key); showWarning(key); });
      [from.input, to.input].forEach(input => input.addEventListener('input', () => showWarning(key)));
      const row = el('div', 'ad-day ad-hh-day',
        Object.assign(el('span', 'ad-day-name', name), { id: `hh-day-${key}` }),
        el('label', 'ad-check', has, ' Има happy hour'),
        from.field, to.field, warn);
      row.setAttribute('role', 'group');
      row.setAttribute('aria-labelledby', `hh-day-${key}`);
      row.setAttribute('aria-describedby', warn.id);
      return row;
    }
    $('#hh-week').append(...DAYS.map(([key, name]) => dayRow({ key, name })));

    // a night with no happy hour keeps its times as they were, out of use, so ticking it again brings them back
    function showHas(key) {
      const { has, from, to } = dayBoxes[key];
      [from, to].forEach(input => { input.disabled = !has.checked; });
    }

    /* ---- the soft warning (#65 H3): a window where the bar is closed, or past its hours, is the Admin's to choose ---- */
    let venueHours = null;   // the bar's weeklySchedule as last loaded, or null when it didn't load: no warnings then
    // a time of a night on one scale: 12:00 and later is that evening, before 12:00 is after midnight (the next day)
    const onTheNight = time => {
      const [h, m] = time.split(':').map(Number);
      const minutes = h * 60 + m;
      return minutes < 12 * 60 ? minutes + 24 * 60 : minutes;
    };
    function warningFor(key) {
      const { has, from, to } = dayBoxes[key];
      if (!venueHours || !has.checked || !from.value || !to.value) return '';
      const hours = venueHours[key];
      const name = DAYS.find(([k]) => k === key)[1].toLowerCase();
      if (!hours) return `Внимание: ${key === 'tuesday' ? 'във' : 'в'} ${name} заведението е затворено, затова сайтът няма да покаже този happy hour. Можеш да го запазиш все пак.`;
      const [start, end] = [onTheNight(from.value), onTheNight(to.value)];
      const [opens, closes] = [onTheNight(hours.opensAt), onTheNight(hours.closesAt)];
      const open = `${hours.opensAt}–${hours.closesAt}`;
      if (end <= opens || start >= closes) return `Внимание: happy hour е изцяло извън работното време (${open}), затова сайтът няма да го покаже. Можеш да го запазиш все пак.`;
      if (start < opens || end > closes) return `Внимание: заведението работи ${open}. Сайтът ще покаже само частта от happy hour вътре в работното време.`;
      return '';
    }
    function showWarning(key) { dayBoxes[key].warn.textContent = warningFor(key); }
    const showWarnings = () => DAYS.forEach(([key]) => showWarning(key));

    /* ---- percentages ---- */
    // what is typed in a percentage box as a whole number from 0 to 100, or undefined (empty, or not one)
    const wholePercent = text => (/^\d{1,3}$/.test(text.trim()) && +text.trim() <= 100 ? +text.trim() : undefined);
    const isFilled = text => text.trim() !== '';
    const mainPercent = () => { const n = wholePercent(mainBox.value); return n >= 1 ? n : undefined; };
    // what a box that follows the level above says in its place: «50 — като горе»
    const inherits = percent => (percent === undefined ? 'като горе' : `${percent === 0 ? 'не участва' : percent} — като горе`);

    /* ---- the groups of drinks ---- */
    const categoryText = new Map();   // a category key → what is typed in its box; kept while the groups are drawn again
    const drinkText = new Map();      // a drink's id → the same
    const openGroups = new Set();     // the keys of the groups folded open
    let menu = null;                  // the groups, as last loaded: [{ key, name, section, drinks: [{ id, name, hidden }] }]
    let ready = false;                // whether the form holds what the bar keeps (it is out of sight until then)
    let loading = false;
    let drawn = [];                   // each group as drawn: { key, box, input, meta, drinks: [{ id, input }] }

    const nameIn = text => (text && typeof text === 'object' ? text.bg : text) || '';
    const drinksWord = n => `${n} ${n === 1 ? 'напитка' : 'напитки'}`;

    /** The groups in the menu's order from what the backend lists: the two cocktail groups, then each Section's categories. */
    function menuFrom({ sections, categories, cocktails }) {
      const cocktailGroup = (key, name, signature) => ({
        key, name, section: null,
        drinks: cocktails.filter(c => Boolean(c.signature) === signature).map(c => ({ id: c.id, name: nameIn(c.name), hidden: Boolean(c.hidden) }))
      });
      const categoryGroup = (c, section) => ({
        key: c.id, name: nameIn(c.name), section,
        drinks: (c.items || []).map(i => ({ id: i.id, name: nameIn(i.name), hidden: Boolean(i.hidden) }))
      });
      const known = new Set(sections.map(s => s.id));
      return [
        cocktailGroup('signature', 'Авторски коктейли', true),
        cocktailGroup('classic', 'Класически коктейли', false),
        ...sections.flatMap(s => categories.filter(c => c.section === s.id).map(c => categoryGroup(c, nameIn(s.name)))),
        // a category whose Section is gone is off the menu, but keeps its percentages
        ...categories.filter(c => !known.has(c.section)).map(c => categoryGroup(c, 'Без раздел'))
      ];
    }

    /** One percentage box: a number or nothing, its error line under it, its words (`labelled`) read before the «%». */
    function percentField({ id, labelledBy, text, onInput }) {
      const input = el('input');
      Object.assign(input, { id, value: text, autocomplete: 'off', inputMode: 'numeric' });
      const unit = Object.assign(el('span', 'ad-hh-unit', '%'), { id: `${id}-unit` });
      unit.setAttribute('aria-hidden', 'true');
      input.setAttribute('aria-labelledby', `${labelledBy} ${unit.id}`);
      input.setAttribute('aria-describedby', `${id}-err`);
      input.addEventListener('input', () => onInput(input.value));
      return { input, field: el('div', 'ad-field ad-hh-pct', input, unit, Object.assign(el('p', 'ad-err'), { id: `${id}-err` })) };
    }

    // what a group says under its name: how many drinks, and how many of them have a percentage of their own
    function showMeta(group) {
      const own = group.drinks.filter(d => isFilled(drinkText.get(d.id) || '')).length;
      group.meta.textContent = `${drinksWord(group.drinks.length)}${own ? ` · ${own} със своя отстъпка` : ''}`;
    }

    function groupBox(group) {
      const id = `hh-c-${group.key}`;
      const panel = Object.assign(el('div', 'ad-hh-drinks'), { id: `hh-panel-${group.key}`, hidden: !openGroups.has(group.key) });
      const name = Object.assign(el('span', 'ad-hh-name', group.name), { id: `${id}-name` });
      const meta = el('span', 'ad-hh-meta');
      const toggle = el('button', 'ad-hh-toggle', name, meta);
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      toggle.setAttribute('aria-controls', panel.id);
      toggle.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute('aria-expanded', String(!panel.hidden));
        openGroups[panel.hidden ? 'delete' : 'add'](group.key);
      });
      const own = percentField({
        id, labelledBy: name.id, text: categoryText.get(group.key) || '',
        onInput: text => { categoryText.set(group.key, text); showPlaceholders(); }
      });
      const drinks = group.drinks.map(drink => {
        const dId = `hh-d-${drink.id}`;
        const label = Object.assign(el('label', '', drink.hidden ? `${drink.name} ` : drink.name), { id: `${dId}-name`, htmlFor: dId });
        if (drink.hidden) label.append(el('span', 'ad-hh-off', '(скрита)'));
        const field = percentField({
          id: dId, labelledBy: label.id, text: drinkText.get(drink.id) || '',
          onInput: text => { drinkText.set(drink.id, text); showMeta(entry); showPlaceholders(); }
        });
        panel.append(el('div', 'ad-hh-drink', label, field.field));
        return { id: drink.id, input: field.input };
      });
      if (!drinks.length) panel.append(el('p', 'ad-hint', 'В тази група още няма напитки.'));
      const entry = { key: group.key, name: group.name, drinks: group.drinks, input: own.input, meta, drinkBoxes: drinks };
      showMeta(entry);
      const box = el('div', 'ad-hh-group', el('div', 'ad-hh-row', toggle, own.field), panel);
      return { entry, box };
    }

    // each box says what it follows: a category the main percentage, a drink its category's own, else the main one
    function showPlaceholders() {
      const main = mainPercent();
      drawn.forEach(group => {
        const own = wholePercent(group.input.value);
        group.input.placeholder = inherits(main);
        group.drinkBoxes.forEach(drink => { drink.input.placeholder = inherits(own === undefined ? main : own); });
      });
    }

    function drawGroups() {
      drawn = [];
      let section = null;
      const parts = [];
      (menu || []).forEach(group => {
        if (group.section !== null && group.section !== section) {
          parts.push(el('h2', 'ad-h4 ad-hh-section', group.section));
        }
        section = group.section;
        const { entry, box } = groupBox(group);
        drawn.push(entry);
        parts.push(box);
      });
      groupsBox.replaceChildren(...parts);
      showPlaceholders();
    }
    mainBox.addEventListener('input', showPlaceholders);

    /* ---- the form ---- */
    /** Put the happy hour in the form; null empties it (signing out). */
    function showHappyHour(hh) {
      form.reset();
      onBox.checked = Boolean(hh) && hh.on;
      DAYS.forEach(([key]) => {
        const window = hh && hh.week[key];
        const box = dayBoxes[key];
        box.has.checked = Boolean(window);
        box.from.value = window ? window.from : '';
        box.to.value = window ? window.to : '';
        showHas(key);
      });
      mainBox.value = hh ? String(hh.discountPercent) : '';
      noteBox['note.bg'].value = hh && hh.note ? hh.note.bg : '';
      noteBox['note.en'].value = hh && hh.note ? hh.note.en : '';
      categoryText.clear();
      drinkText.clear();
      if (hh) {
        Object.entries(hh.categories).forEach(([key, percent]) => categoryText.set(key, String(percent)));
        Object.entries(hh.drinks).forEach(([key, percent]) => drinkText.set(key, String(percent)));
      }
      drawGroups();
      showWarnings();
    }

    /** What the backend is sent, from what is typed (only once fieldsToFix() has found nothing wrong). */
    function bodyFromForm() {
      const typed = name => noteBox[name].value.trim();
      const overrides = pairs => Object.fromEntries(pairs.filter(([, text]) => isFilled(text)).map(([key, text]) => [key, wholePercent(text)]));
      return {
        on: onBox.checked,
        week: Object.fromEntries(DAYS.map(([key]) => {
          const { has, from, to } = dayBoxes[key];
          return [key, has.checked ? { from: from.value, to: to.value } : null];
        })),
        discountPercent: mainPercent(),
        note: typed('note.bg') === '' && typed('note.en') === '' ? null : { bg: typed('note.bg'), en: typed('note.en') },
        categories: overrides(drawn.map(g => [g.key, g.input.value])),
        drinks: overrides(drawn.flatMap(g => g.drinkBoxes.map(d => [d.id, d.input.value])))
      };
    }

    /** What to say next to each field, by its name (the backend's), for showFieldErrors; built as the groups are drawn. */
    function explainFields() {
      const fields = {
        on: { input: onBox, message: 'Избери дали happy hour е включен.' },
        discountPercent: { input: mainBox, message: MAIN_SAYS },
        ...bilingualFields({
          inputs: noteBox, name: 'note',
          say: 'Напиши бележката на двата езика, до 200 знака на всеки, или я изтрий и от двата.',
          sayEach: lang => `Напиши бележката ${lang}, до 200 знака, или я изтрий и от двата езика.`
        })
      };
      // the backend refuses a note too long on `note` itself: the box with too much in it is the one to look at
      if (noteBox['note.en'].value.trim().length > 200 && noteBox['note.bg'].value.trim().length <= 200) fields.note.input = noteBox['note.en'];
      DAYS.forEach(([key]) => {
        const { from, to } = dayBoxes[key];
        fields[`week.${key}.from`] = { input: from, message: 'Напиши кога започва, например 18:00.' };
        fields[`week.${key}.to`] = { input: to, message: 'Напиши кога свършва, например 20:00, или 01:00 за един през нощта.' };
        fields[`week.${key}`] = { input: from, message: WINDOW_SAYS };
      });
      drawn.forEach(group => {
        fields[`categories.${group.key}`] = { input: group.input, message: OVERRIDE_SAYS };
        group.drinkBoxes.forEach(drink => { fields[`drinks.${drink.id}`] = { input: drink.input, message: OVERRIDE_SAYS }; });
      });
      return fields;
    }

    /** What is wrong without asking the backend, by the backend's names, in the form's order: so all of it is fixed in one pass. */
    function fieldsToFix() {
      const wrongOverride = text => isFilled(text) && wholePercent(text) === undefined;
      return [
        ...DAYS.flatMap(([key]) => {
          const { has, from, to } = dayBoxes[key];
          return has.checked ? [!from.value && `week.${key}.from`, !to.value && `week.${key}.to`] : [];
        }),
        mainPercent() === undefined && 'discountPercent',
        missingHalf({ pair: { bg: noteBox['note.bg'].value, en: noteBox['note.en'].value }, prefix: 'note' }),
        ...drawn.flatMap(g => [wrongOverride(g.input.value) && `categories.${g.key}`,
          ...g.drinkBoxes.map(d => wrongOverride(d.input.value) && `drinks.${d.id}`)])
      ].filter(Boolean);
    }

    // a wrong drink sits in a group that may be folded shut, where it can't take the focus: open that group first
    function openGroupsOf(names) {
      names.forEach(name => {
        const group = name.startsWith('drinks.') && drawn.find(g => g.drinkBoxes.some(d => `drinks.${d.id}` === name));
        if (!group) return;
        const panel = $(`#hh-panel-${group.key}`);
        panel.hidden = false;
        openGroups.add(group.key);
        panel.parentElement.querySelector('.ad-hh-toggle').setAttribute('aria-expanded', 'true');
      });
    }

    function showWrong(names) {
      openGroupsOf(names);
      return showFieldErrors({ fields: explainFields(), names });
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      said.textContent = '';
      clearMessages(form);
      const toFix = fieldsToFix();
      if (toFix.length) { showWrong(toFix); return; }
      const res = await busy({ form, work: () => callAsAdmin({ method: 'PUT', path: '/admin/happy-hour', body: bodyFromForm() }) });
      const formSays = text => { formErr.textContent = text; };
      if (res.status === 200) {
        showHappyHour(res.body);
        said.textContent = SAVED;
      } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
        if (!showWrong(res.body.details.map(d => d.field))) formSays(`Не е запазено: ${failureReason(400)}`);
      } else if (res.timedOut) {
        // it may have been saved before the time ran out; what was typed stays for a second try
        formSays('Сървърът не отговори навреме и не е ясно дали е запазено. Опитай пак: записът замества всичко наведнъж.');
      } else {
        formSays(`Не е запазено: ${failureReason(res.status)}`);
      }
    });

    /* ---- loading ---- */
    const fetchMenu = () => Promise.all([
      callAsAdmin({ method: 'GET', path: '/admin/sections' }),
      callAsAdmin({ method: 'GET', path: '/admin/categories' }),
      callAsAdmin({ method: 'GET', path: '/admin/cocktails' }),
      callAsAdmin({ method: 'GET', path: '/admin/venue-settings' })
    ]);
    const menuFromAnswers = ([sections, categories, cocktails]) => menuFrom({ sections: sections.body, categories: categories.body, cocktails: cocktails.body });

    /** Fetch the happy hour and the menu it is drawn on, and show them. The form stays out of sight until it holds what the bar keeps. */
    async function loadHappyHour() {
      if (loading) return;
      loading = true;
      ready = false;
      // out of sight until it holds what the bar keeps: what is typed before then would be written over, and a form
      // left empty by a failed load would replace the bar's happy hour, and every percentage in it, with what is typed
      form.hidden = true;
      form.setAttribute('aria-busy', 'true');
      const [happyHour, menuAnswers] = await Promise.all([callAsAdmin({ method: 'GET', path: '/admin/happy-hour' }), fetchMenu()]);
      form.removeAttribute('aria-busy');
      const failed = [happyHour, ...menuAnswers.slice(0, 3)].find(res => res.status !== 200);
      $('#happy-hour-load-err').textContent = failed ? `Happy hour не се зареди: ${failureReason(failed.status)}` : '';
      $('#happy-hour-retry').hidden = !failed;
      form.hidden = Boolean(failed);
      loading = false;
      if (failed) return;
      menu = menuFromAnswers(menuAnswers);
      // the hours only warn: a bar whose hours didn't load gets no warnings, and can still save
      venueHours = menuAnswers[3].status === 200 ? menuAnswers[3].body.weeklySchedule : null;
      showHappyHour(happyHour.body);
      said.textContent = '';
      ready = true;
    }

    $('#happy-hour-retry button').addEventListener('click', loadHappyHour);

    // Coming to this section: the first time (or after a load that failed) it is loaded; after that the menu and the
    // hours may have changed since (a drink added, a closing time moved), so the groups are drawn again from the new
    // menu and the warnings again, and everything typed stays
    let refreshing = false;
    addEventListener('hashchange', async () => {
      if (location.hash !== '#happy-hour' || loading || refreshing) return;
      if (!ready) { loadHappyHour(); return; }
      refreshing = true;
      const answers = await fetchMenu();
      refreshing = false;
      if (!ready || answers.slice(0, 3).some(res => res.status !== 200)) return;
      const fresh = menuFromAnswers(answers);
      if (JSON.stringify(fresh) !== JSON.stringify(menu)) { menu = fresh; drawGroups(); }
      venueHours = answers[3].status === 200 ? answers[3].body.weeklySchedule : null;
      showWarnings();
    });

    // Signing out: an empty form, no answer left on screen
    function clearHappyHour() {
      menu = null;
      ready = false;
      venueHours = null;
      openGroups.clear();
      showHappyHour(null);
      clearMessages(form);
      said.textContent = '';
    }

    // as they sign in, only when the address names this section: the others are fetched when it is chosen
    registerSection({ id: 'happy-hour', load: () => (location.hash === '#happy-hour' ? loadHappyHour() : undefined), clear: clearHappyHour });
  }
  // [/#67 happy hour]

  // [#40 categories] the Categories section: the menu's Sections (#62), the categories in them, and their items
  {
    // (#48 moved the items in the form to the shared menuItemsEditor, with bothOrNone and missingHalf, which a Special
    // night's own groups use too: what the admin sees and sends is as before)
    // (#58 moved the order sentence to the shared orderSentence, and the move to the shared moveInOrder, which the base
    // spirits use too)
    // (#62: the Sections are a list the admin keeps, at the top of this section ([#62 sections] below). «Раздел» in the
    // form offers them, and the lists, one per Section, follow them, as last loaded; a category whose Section is gone
    // is listed last, under «Без раздел»)
    /* A category, as GET /admin/categories lists them (in the menu's order: by their Sections' order first):
         { id, slug, section: a Section's id, name: { bg, en }, servingSize: { bg, en } | null, position,
           items: [{ id, name: { bg, en }, note: { bg, en } | null, price: cents | null, hidden }] }
       A save sends it whole, its items in their order included, and the backend keeps exactly that: so an item is
       added, changed, moved, hidden or removed in the form, and saved with the rest. A new item goes with id null.
       position counts from 1 within a section; moving a category saves each one whose place changed, in turn. A hidden
       item is named in its category's row in the list, and its «Покажи» saves the category at once with it shown.
       A category whose Section is gone (saved into it at the instant it was deleted) is off the menu: it has no place
       to move to, and its save asks for a Section, as the backend does. */
    const catForm = $('#category-form');
    const catFields = catForm.elements;
    const itemList = $('#cat-items');
    const catSaid = $('#categories-said');

    let categories = [];        // as last loaded
    let categoriesLoaded = false; // whether `categories` is the backend's yet: until then a Section's row counts none
    let menuSections = [];      // the Sections, in their order, as last loaded ([#62 sections] below)
    let menuSectionsLoaded = false; // whether `menuSections` is the backend's yet: until then no category is without one
    const listBySection = new Map(); // a Section's id → its list of categories, as last drawn
    let editingCategory = null; // the category the form changes, or null for a new one
    const listLock = { busy: false }; // a move or a «Покажи» is being saved: the list's arrows and «Покажи» wait till it's reloaded

    const rowsWord = n => `${n} ${n === 1 ? 'ред' : 'реда'}`;
    const hiddenWord = n => `${n} ${n === 1 ? 'скрит' : 'скрити'}`;
    const categoriesWord = n => `${n} ${n === 1 ? 'категория' : 'категории'}`;
    // what is typed in the category's own pair of boxes, by their name: typedPair('name') → { bg, en }
    const typedPair = name => ({ bg: catFields[`${name}.bg`].value, en: catFields[`${name}.en`].value });
    // `section` is a Section's id: a new category, or one moved to another Section, goes last there (categoryBody)
    const lastPosition = section => Math.max(0, ...categories.filter(c => c.section === section).map(c => c.position));
    // the categories in a Section, in their order, as last loaded
    const categoriesIn = menuSection => categories.filter(c => c.section === menuSection.id);
    // a category saved whole, over the one with its id
    const saveCategory = ({ id, ...category }) => callAsAdmin({ method: 'PUT', path: `/admin/categories/${encodeURIComponent(id)}`, body: category });

    /* ---- the items in the form: added, changed, moved, hidden or removed there, and saved with the rest ---- */
    const itemsInForm = menuItemsEditor({ list: itemList, addButton: catForm.querySelector('[data-add-item]'), idPrefix: 'cat-item' });

    /* ---- the form ---- */
    // a new category's slug follows its English name, until the admin types one of their own
    const keepCategorySlug = slugFollows({ name: catFields['name.en'], slug: catFields.slug });

    /** Put the form in "change this category" mode with what it holds, or back to an empty new one (null). */
    function showCategoryInForm(category) {
      editingCategory = category;
      clearMessages(catForm);
      catForm.reset();
      keepCategorySlug(Boolean(category));
      if (category) {
        catFields.section.value = category.section;
        catFields.slug.value = category.slug;
        catFields['name.bg'].value = category.name.bg;
        catFields['name.en'].value = category.name.en;
        catFields['servingSize.bg'].value = category.servingSize ? category.servingSize.bg : '';
        catFields['servingSize.en'].value = category.servingSize ? category.servingSize.en : '';
      }
      itemsInForm.show(category ? category.items : []);
      showCategoryFormMode();
      if (category) {
        catForm.scrollIntoView({ block: 'start' });
        catFields['name.bg'].focus();
      }
    }

    function showCategoryFormMode() {
      $('#category-form-h').textContent = editingCategory ? 'Промяна на категория' : 'Нова категория';
      catForm.querySelector('[type="submit"]').textContent = editingCategory ? 'Запази промените' : 'Добави категория';
      catForm.querySelector('[data-cancel-edit]').hidden = !editingCategory;
    }

    catForm.querySelector('[data-cancel-edit]').addEventListener('click', () => showCategoryInForm(null));

    /** What to tell the admin next to each field, by the backend's name for it (details[].field). */
    function categoryFields() {
      const both = 'Напиши името на двата езика.';
      const serving = 'Напиши мярката на двата езика, или остави и двете празни.';
      const fields = {
        section: { input: catFields.section, message: 'Избери раздел.' },
        slug: { input: catFields.slug, message: 'Напиши адреса с малки латински букви, цифри и тирета, например irish-whiskey.' },
        name: { input: catFields['name.bg'], message: both },
        'name.bg': { input: catFields['name.bg'], message: 'Напиши името на български.' },
        'name.en': { input: catFields['name.en'], message: 'Напиши името на английски.' },
        servingSize: { input: catFields['servingSize.bg'], message: serving },
        'servingSize.bg': { input: catFields['servingSize.bg'], message: serving },
        'servingSize.en': { input: catFields['servingSize.en'], message: serving }
      };
      Object.assign(fields, itemsInForm.fields('items'));
      return fields;
    }

    /**
     * The fields the panel can see are wrong without asking the backend, by the backend's names, in the form's order,
     * so the admin fixes everything in one pass. A price that can't be read is never sent: it would have to become
     * "unconfirmed" or a guess.
     */
    function categoryFieldsToFix() {
      const empty = name => catFields[name].value.trim() === '';
      return [
        // none chosen: its Section is gone, or none could be loaded
        !catFields.section.value && 'section',
        !SLUG.test(catFields.slug.value.trim()) && 'slug',
        empty('name.bg') && 'name.bg',
        empty('name.en') && 'name.en',
        missingHalf({ pair: typedPair('servingSize'), prefix: 'servingSize' }),
        ...itemsInForm.toFix('items')
      ].filter(Boolean);
    }

    /**
     * The category as the form holds it, as the backend takes it. A new one, or one moved to another section, goes last;
     * one that stays keeps its place as last loaded (it may have been moved with the arrows since the form opened).
     */
    function categoryBody() {
      const section = catFields.section.value;
      const loaded = editingCategory && (categories.find(c => c.id === editingCategory.id) || editingCategory);
      const stays = loaded && loaded.section === section;
      return {
        slug: catFields.slug.value.trim(),
        section,
        name: typedPair('name'),
        servingSize: bothOrNone(typedPair('servingSize')),
        position: stays ? loaded.position : lastPosition(section) + 1,
        items: itemsInForm.body()
      };
    }

    catForm.addEventListener('submit', async e => {
      e.preventDefault();
      catSaid.textContent = '';
      clearMessages(catForm);
      const toFix = categoryFieldsToFix();
      if (toFix.length) { showFieldErrors({ fields: categoryFields(), names: toFix }); return; }
      const body = categoryBody();
      const res = await busy({
        form: catForm,
        work: () => (editingCategory
          ? saveCategory({ ...body, id: editingCategory.id })
          : callAsAdmin({ method: 'POST', path: '/admin/categories', body }))
      });
      const formErr = $('#category-form-err');
      if (res.status === 200 || res.status === 201) {
        catSaid.textContent = editingCategory ? 'Промените са запазени.' : 'Категорията е добавена.';
        showCategoryInForm(null);
        loadCategories();
      } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
        const names = res.body.details.map(d => d.field);
        if (!showFieldErrors({ fields: categoryFields(), names })) {
          formErr.textContent = `Не е запазено: ${failureReason(res.status)}`;
        }
        // the Section chosen is gone (deleted from another tab or phone): «Раздел» offers the ones still there
        if (names.includes('section')) loadMenuSections();
      } else if (codeOf(res) === 'DUPLICATE_SLUG') {
        markInvalid({ input: catFields.slug, message: 'Друга категория вече има този адрес. Избери друг.' });
        catFields.slug.focus();
      } else if (codeOf(res) === 'CATEGORY_NOT_FOUND') {
        // deleted meanwhile (another tab, another phone): what was typed stays, and can be added as a new category
        editingCategory = null;
        itemsInForm.forgetIds();
        showCategoryFormMode();
        formErr.textContent = 'Тази категория вече е изтрита. Написаното остава: можеш да я добавиш като нова.';
        loadCategories();
      } else if (res.timedOut) {
        formErr.textContent = NOT_SURE_SAVED;
        loadCategories();
      } else {
        formErr.textContent = `Не е запазено: ${failureReason(res.status)}`;
      }
    });

    /* ---- the lists ---- */
    /** Fetch the categories and show each section's, in the menu's order. Resolves to whether they loaded. */
    async function loadCategories() {
      const lists = $('#category-lists');
      lists.setAttribute('aria-busy', 'true');
      const res = await callAsAdmin({ method: 'GET', path: '/admin/categories' });
      lists.removeAttribute('aria-busy');
      const loaded = res.status === 200;
      $('#categories-load-err').textContent = loaded ? '' : `Категориите не се заредиха: ${failureReason(res.status)}`;
      $('#categories-retry').hidden = loaded;
      if (!loaded) return false;
      categories = res.body;
      categoriesLoaded = true;
      showLists();
      showMenuSections();
      return true;
    }

    $('#categories-retry button').addEventListener('click', loadCategories);

    /**
     * One list per Section, in their order, each under the Section's name, before the error line. The categories whose
     * Section is gone (deleted at the instant one was saved) come last, under «Без раздел», only when there are any:
     * the admin opens each to choose it a Section, or deletes it. They have no place to move to, so their arrows are off.
     */
    function showLists() {
      const box = $('#category-lists');
      box.querySelectorAll('[data-section-list]').forEach(node => node.remove());
      listBySection.clear();
      // a heading, a note under it if any, and the list; `placed`: false for those without a Section, arrows off
      const listUnder = ({ id, name, inList, note, placed = true }) => {
        const heading = Object.assign(el('h2', 'ad-h2', name), { id });
        const list = el('ul', 'ad-cats');
        list.setAttribute('aria-labelledby', heading.id);
        list.append(...inList.map((category, at) => categoryRow({ category, first: !placed || at === 0, last: !placed || at === inList.length - 1 })));
        const nodes = [heading, ...(note ? [el('p', 'ad-hint', note)] : []), list];
        nodes.forEach(node => { node.dataset.sectionList = ''; });
        return { list, nodes };
      };
      const drawn = menuSections.flatMap((menuSection, i) => {
        const { list, nodes } = listUnder({ id: `cat-list-${i}-h`, name: menuSection.name.bg, inList: categoriesIn(menuSection) });
        listBySection.set(menuSection.id, list);
        return nodes;
      });
      const known = new Set(menuSections.map(s => s.id));
      const withoutOne = menuSectionsLoaded ? categories.filter(c => !known.has(c.section)) : [];
      if (withoutOne.length) {
        drawn.push(...listUnder({
          id: 'cat-list-none-h',
          name: 'Без раздел',
          inList: withoutOne,
          note: 'Разделът им вече го няма и менюто не ги показва. Избери им раздел с «Промени» или ги изтрий.',
          placed: false
        }).nodes);
      }
      $('#categories-load-err').before(...drawn);
    }

    function categoryRow({ category, first, last }) {
      // each button says which category it acts on, for a screen reader going from button to button
      const which = ` „${category.name.bg}“`;
      const en = el('span', 'ad-cat-en', category.name.en);
      en.lang = 'en';
      const hiddenItems = category.items.filter(item => item.hidden);
      const meta = [
        category.servingSize && category.servingSize.bg,
        rowsWord(category.items.length) + (hiddenItems.length ? `, ${hiddenWord(hiddenItems.length)}` : ''),
        // its slug: its address on the menu (/mainmenu/#gin), in a List as in an Accordion. None when a Section has that
        // slug: the page gives the id to the Section, and a link to it lands there
        !menuSections.some(s => s.slug === category.slug) && `#${category.slug}`
      ].filter(Boolean).join(' · ');
      // each hidden item by name, and the one click that puts it back on the site
      const offSite = hiddenItems.length > 0 && el('span', 'ad-cat-off',
        `${hiddenItems.length === 1 ? 'Скрит' : 'Скрити'} от сайта: `,
        ...hiddenItems.map(item => el('span', 'ad-cat-off-item', `${item.name.bg} `,
          button({ label: 'Покажи', screenReaderText: ` „${item.name.bg}“`, onClick: () => showOnSite({ category, item }) }), ' ')));
      const li = el('li', '',
        el('span', 'ad-cat-name', category.name.bg, en),
        el('span', 'ad-cat-meta', meta),
        ...(offSite ? [offSite] : []),
        el('span', 'ad-cat-acts',
          el('span', 'ad-moves',
            moveButton({ direction: 'up', name: category.name.bg, disabled: first, onClick: () => moveCategory({ category, by: -1 }) }),
            moveButton({ direction: 'down', name: category.name.bg, disabled: last, onClick: () => moveCategory({ category, by: 1 }) })),
          button({ label: 'Промени', screenReaderText: which, onClick: () => showCategoryInForm(category) }),
          button({ label: 'Изтрий', screenReaderText: which, onClick: () => deleteCategory(category) })));
      li.dataset.category = category.id;
      return li;
    }

    /** One place up (by -1) or down (by 1) within its section, each category saved whole (moveInOrder). */
    function moveCategory({ category, by }) {
      return moveInOrder({
        list: categories.filter(c => c.section === category.section),
        one: category,
        by,
        lock: listLock,
        save: saveCategory,
        said: catSaid,
        what: 'Подредбата',
        reload: loadCategories,
        rowOf: () => [...(listBySection.get(category.section) || { children: [] }).children].find(li => li.dataset.category === category.id)
      });
    }

    /** Say how it went, then rebuild the lists. The rebuild takes with it the button that had the focus, so the
     *  keyboard goes on from the answer. Resolves once the lists are back. */
    function answerThenReload(text) {
      catSaid.textContent = text;
      catSaid.focus();
      return loadCategories();
    }

    /**
     * Back on the site in one click: the category saved whole, as last loaded, with `item` no longer hidden. Not while
     * a move is being saved: the category as last loaded still has its old place, and saving it would undo the move.
     */
    async function showOnSite({ category, item }) {
      if (listLock.busy) return;
      listLock.busy = true;
      const res = await saveCategory({ ...category, items: category.items.map(i => (i.id === item.id ? { ...i, hidden: false } : i)) });
      // the form, when it holds this category, follows: saving it later must not hide the item again
      if (res.status === 200 && editingCategory && editingCategory.id === category.id) {
        itemsInForm.showOnSite(item.id);
      }
      await answerThenReload(res.status === 200 ? `„${item.name.bg}“ отново се показва на сайта.` : `Не е запазено: ${failureReason(res.status)}`);
      listLock.busy = false;
    }

    async function deleteCategory(category) {
      if (!(await confirmDelete(`„${category.name.bg}“ (${rowsWord(category.items.length)})`))) return;
      const res = await callAsAdmin({ method: 'DELETE', path: `/admin/categories/${encodeURIComponent(category.id)}` });
      // CATEGORY_NOT_FOUND: it was already gone, which is what the admin wanted
      const gone = res.status === 204 || codeOf(res) === 'CATEGORY_NOT_FOUND';
      if (gone && editingCategory && editingCategory.id === category.id) showCategoryInForm(null);
      answerThenReload(gone ? 'Категорията е изтрита.' : `Не е изтрита: ${failureReason(res.status)}`);
    }

    // Signing out: the form back to a new category, the lists and the last answer gone
    function clearCategories() {
      showCategoryInForm(null);
      categories = [];
      categoriesLoaded = false;
      showLists();
      catSaid.textContent = '';
    }

    // [#62 sections] the Sections of the menu, a list the admin keeps at the top of this section
    /* GET /admin/sections lists them in the menu's order:
         [{ id, slug, name: { bg, en }, description: { bg, en } | null, look: 'list' | 'accordion', position }]
       The menu shows them after the cocktails, in this order, each under its name, with its description under that; a
       List shows each category open, an Accordion each one as a fold-out. One form adds a Section, or changes the one
       picked from the list: PUT /admin/sections/:id saves it whole. A new one goes last; moving one saves each whose
       place changed, in turn, as for categories. Its slug is its address on the menu page (/mainmenu/#nuts): unique
       among the Sections (DUPLICATE_SLUG), and never one of the page's own ids, which the backend refuses on `slug`.
       «Раздел» in the category form and the lists below follow every change here, and every load. The backend refuses
       to delete one that holds a category, hidden items and all (SECTION_IN_USE, a message only): the panel names
       those categories, as far as it knows them, for the admin to move or delete first. */
    const secForm = $('#section-form');
    const sf = secForm.elements;
    const secSaid = $('#sections-said');
    const secList = $('#section-list');
    const LOOK_WORDS = { list: 'Списък', accordion: 'Акордеон' };

    let editingSection = null;   // the Section the form changes, or null for a new one
    // a new Section's slug follows its English name, until the admin types one of their own
    const keepSectionSlug = slugFollows({ name: sf['name.en'], slug: sf.slug });
    const sectionsLock = { busy: false }; // a move is being saved: the arrows wait till the list is reloaded

    const saveSection = ({ id, slug, name, description, look, position }) =>
      callAsAdmin({ method: 'PUT', path: `/admin/sections/${encodeURIComponent(id)}`, body: { slug, name, description, look, position } });
    const typedSectionPair = name => ({ bg: sf[`${name}.bg`].value.trim(), en: sf[`${name}.en`].value.trim() });
    // the most characters a description holds in each language, as the backend counts them (once trimmed)
    const DESCRIPTION_MOST = 300;
    const TOO_LONG = 'Описанието е до 300 знака на всеки език.';

    /** What to tell the admin next to each field, by the backend's name for it (details[].field). */
    function sectionFields() {
      // a slug the panel finds well made and the backend still refuses is one of the menu page's own
      const slugMessage = SLUG.test(sf.slug.value.trim())
        ? 'Този адрес е запазен за страницата на менюто. Избери друг.'
        : 'Напиши адреса с малки латински букви, цифри и тирета, например nuts.';
      return {
        ...bilingualFields({ inputs: sf, name: 'name', say: 'Напиши името на двата езика.', sayEach: lang => `Напиши името ${lang}.` }),
        // the whole description is refused only when too long: the panel sends both languages or none
        ...bilingualFields({ inputs: sf, name: 'description', say: TOO_LONG, sayEach: lang => `Напиши описанието и ${lang}, или изтрий и двете.` }),
        // the panel's own check: too long in one language, on that language's box (the backend says `description` alone)
        'description.bg.long': { input: sf['description.bg'], message: TOO_LONG },
        'description.en.long': { input: sf['description.en'], message: TOO_LONG },
        slug: { input: sf.slug, message: slugMessage },
        look: { input: $('#sec-look'), message: 'Избери изглед.' }
      };
    }

    /** «Раздел» in the category form offers the Sections, in their order. What it had chosen stays chosen while it is
     *  on the list; a category being changed whose Section no longer is has none chosen, so a Save asks for one. */
    function offerSections() {
      const chosen = catFields.section.value || (editingCategory ? editingCategory.section : '');
      options({ select: catFields.section, list: menuSections.map(s => [s.id, s.name.bg]) });
      if (chosen) catFields.section.value = chosen;
    }

    /** Fetch the Sections and show them; «Раздел» and the lists of categories follow. */
    async function loadMenuSections() {
      secList.setAttribute('aria-busy', 'true');
      const res = await callAsAdmin({ method: 'GET', path: '/admin/sections' });
      secList.removeAttribute('aria-busy');
      const loaded = res.status === 200;
      $('#sections-load-err').textContent = loaded ? '' : `Разделите не се заредиха: ${failureReason(res.status)}`;
      $('#sections-retry').hidden = loaded;
      if (!loaded) return;
      menuSections = res.body;
      menuSectionsLoaded = true;
      showMenuSections();
      offerSections();
      showLists();
    }

    $('#sections-retry button').addEventListener('click', loadMenuSections);

    function showMenuSections() {
      secList.replaceChildren(...menuSections.map((menuSection, i) => sectionRow({ menuSection, first: i === 0, last: i === menuSections.length - 1 })));
    }

    /** A row of the list: the name in both languages, its look, its address and how many categories are in it, and its buttons. */
    function sectionRow({ menuSection, first, last }) {
      // each button says which Section it acts on, for a screen reader going from button to button
      const name = menuSection.name.bg;
      const which = ` „${name}“`;
      const en = el('span', 'ad-cat-en', menuSection.name.en);
      en.lang = 'en';
      const held = categoriesIn(menuSection).length;
      const count = !categoriesLoaded ? '' : held ? categoriesWord(held) : 'Без категории: менюто не го показва.';
      const li = el('li', '',
        el('span', 'ad-cat-name', name, en),
        el('span', 'ad-cat-meta', [LOOK_WORDS[menuSection.look], `#${menuSection.slug}`, count].filter(Boolean).join(' · ')),
        el('span', 'ad-cat-acts',
          el('span', 'ad-moves',
            moveButton({ direction: 'up', name, disabled: first, onClick: () => moveSection({ menuSection, by: -1 }) }),
            moveButton({ direction: 'down', name, disabled: last, onClick: () => moveSection({ menuSection, by: 1 }) })),
          button({ label: 'Промени', screenReaderText: which, onClick: () => showSectionInForm(menuSection) }),
          button({ label: 'Изтрий', screenReaderText: which, onClick: () => deleteSection(menuSection) })));
      li.dataset.menuSection = menuSection.id;
      return li;
    }

    /** Put the form in "change this Section" mode with what it holds, or back to an empty new one (null). */
    function showSectionInForm(menuSection) {
      editingSection = menuSection;
      clearMessages(secForm);
      secForm.reset();
      keepSectionSlug(Boolean(menuSection));
      if (menuSection) {
        const { name, description, slug, look } = menuSection;
        sf['name.bg'].value = name.bg;
        sf['name.en'].value = name.en;
        sf['description.bg'].value = description ? description.bg : '';
        sf['description.en'].value = description ? description.en : '';
        sf.slug.value = slug;
        sf.look.value = look;
      }
      showSectionFormMode();
      if (menuSection) sf['name.bg'].focus();
    }

    function showSectionFormMode() {
      $('#section-form-h').textContent = editingSection ? 'Промяна на раздел' : 'Нов раздел';
      secForm.querySelector('[type="submit"]').textContent = editingSection ? 'Запази раздела' : 'Добави раздел';
      secForm.querySelector('[data-cancel-edit]').hidden = !editingSection;
    }

    secForm.querySelector('[data-cancel-edit]').addEventListener('click', () => showSectionInForm(null));

    secForm.addEventListener('submit', async e => {
      e.preventDefault();
      secSaid.textContent = '';
      clearMessages(secForm);
      const name = typedSectionPair('name');
      const description = typedSectionPair('description');
      const slug = sf.slug.value.trim();
      // what the panel can see is wrong, in the form's order, so the admin fixes it all in one pass
      const toFix = [
        !name.bg && 'name.bg',
        !name.en && 'name.en',
        missingHalf({ pair: description, prefix: 'description' }),
        description.bg.length > DESCRIPTION_MOST && 'description.bg.long',
        description.en.length > DESCRIPTION_MOST && 'description.en.long',
        !SLUG.test(slug) && 'slug'
      ].filter(Boolean);
      if (toFix.length) { showFieldErrors({ fields: sectionFields(), names: toFix }); return; }
      // a changed one keeps its place as last loaded (it may have been moved since the form opened); a new one goes last
      const loaded = editingSection && menuSections.find(s => s.id === editingSection.id);
      const position = loaded ? loaded.position : Math.max(0, ...menuSections.map(s => s.position)) + 1;
      const body = { slug, name, description: bothOrNone(description), look: sf.look.value, position };
      const res = await busy({
        form: secForm,
        work: () => (editingSection
          ? saveSection({ ...body, id: editingSection.id })
          : callAsAdmin({ method: 'POST', path: '/admin/sections', body }))
      });
      const err = $('#section-form-err');
      if (res.status === 200 || res.status === 201) {
        secSaid.textContent = editingSection ? 'Разделът е запазен.' : 'Разделът е добавен.';
        showSectionInForm(null);
        loadMenuSections();
      } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
        if (!showFieldErrors({ fields: sectionFields(), names: res.body.details.map(d => d.field) })) err.textContent = `Не е запазено: ${failureReason(res.status)}`;
      } else if (codeOf(res) === 'DUPLICATE_SLUG') {
        markInvalid({ input: sf.slug, message: 'Друг раздел вече има този адрес. Избери друг.' });
        sf.slug.focus();
      } else if (codeOf(res) === 'SECTION_NOT_FOUND') {
        // deleted meanwhile (another tab, another phone): what was typed stays, and can be added as a new one
        editingSection = null;
        showSectionFormMode();
        err.textContent = 'Този раздел вече е изтрит. Написаното остава: можеш да го добавиш като нов.';
        loadMenuSections();
      } else if (res.timedOut) {
        err.textContent = NOT_SURE_SAVED;
        loadMenuSections();
      } else {
        err.textContent = `Не е запазено: ${failureReason(res.status)}`;
      }
    });

    /** One place up (by -1) or down (by 1), each Section saved whole (moveInOrder). */
    function moveSection({ menuSection, by }) {
      return moveInOrder({
        list: menuSections,
        one: menuSection,
        by,
        lock: sectionsLock,
        save: saveSection,
        said: secSaid,
        what: 'Подредбата на разделите',
        reload: loadMenuSections,
        rowOf: () => [...secList.children].find(li => li.dataset.menuSection === menuSection.id),
        // no row with an arrow on (deleted meanwhile, or the only one left): the keyboard goes on from the answer
        elseFocus: secSaid
      });
    }

    /** Why a Section wasn't deleted: the categories in it, by name, as far as the panel knows them. */
    function inUseSentence(menuSection) {
      const names = categoriesIn(menuSection).map(c => `„${c.name.bg}“`);
      const inIt = names.length === 0 ? 'в него има категория. Премести я в друг раздел или я изтрий'
        : names.length === 1 ? `в него е категорията ${names[0]}. Премести я в друг раздел или я изтрий`
          : `в него са категориите ${andList(names)}. Премести ги в друг раздел или ги изтрий`;
      return `Разделът „${menuSection.name.bg}“ не е изтрит: ${inIt} и опитай пак.`;
    }

    async function deleteSection(menuSection) {
      if (!(await confirmDelete(`раздела „${menuSection.name.bg}“`))) return;
      const res = await callAsAdmin({ method: 'DELETE', path: `/admin/sections/${encodeURIComponent(menuSection.id)}` });
      // SECTION_NOT_FOUND: it was already gone, which is what the admin wanted
      const gone = res.status === 204 || codeOf(res) === 'SECTION_NOT_FOUND';
      const inUse = codeOf(res) === 'SECTION_IN_USE';
      if (gone && editingSection && editingSection.id === menuSection.id) showSectionInForm(null);
      secSaid.textContent = gone ? 'Разделът е изтрит.'
        : inUse ? inUseSentence(menuSection) : `Не е изтрит: ${failureReason(res.status)}`;
      // the list is rebuilt next, taking with it the button that had the focus: the keyboard goes on from the answer
      secSaid.focus();
      loadMenuSections();
      // a category this tab hasn't seen yet, perhaps: the lists below show it
      if (inUse) loadCategories();
    }

    // Signing out: the form back to a new Section, the list, «Раздел» and the last answer gone
    function clearMenuSections() {
      menuSections = [];
      menuSectionsLoaded = false;
      showSectionInForm(null);
      secList.replaceChildren();
      secSaid.textContent = '';
      offerSections();
      showLists();
    }
    // [/#62 sections]

    registerSection({
      id: 'categories',
      // the Sections first or the categories first, whichever answers: each draws what it can, and again once both are in
      load: () => Promise.all([loadMenuSections(), loadCategories()]),
      clear: () => { clearCategories(); clearMenuSections(); }
    });
  }
  // [/#40 categories]

  // [#41 cocktails] the Cocktails section
  {
    // (#47 moved the photo's thumbnail, the form upload, the refused upload's words and the bilingual fields to the
    // shared photoThumbnail, uploadBody, uploadRefusal and bilingualFields, which a Special night's Banner uses too:
    // what the admin sees and sends is as before)
    /* GET /admin/cocktails lists every cocktail, hidden ones too: the signature ones in the bar's order (the menu's, the
       carousel's, the home page index's), then (#45) the classic ones in theirs (the menu's classics section):
         [{ id, slug, name, signature, slogan, description, ingredients: { bg, en }, baseSpirit, volumeMl, price,
            accentColour, featured, hidden, position, photo: { path, width, height, alt: { bg, en } } | null }]
       A signature cocktail always has its photo, and slogan, description and accent colour; only it may be on the home
       page. A classic one has none of those: slogan, description and accentColour are null, featured is false.
       One form adds a cocktail, or changes the one picked from a list; it shows only the fields its kind needs. A
       signature cocktail's photo is a file the backend keeps: it goes with the details in one form upload, so one Save
       adds a new one with its photo, or changes one and its new photo, or makes a classic one signature. Making a
       signature one classic lets its photo go, so the panel asks first. Each kind has a list of its own, in an order of
       its own: the arrows in a list move a cocktail among its kind, and so does a place typed in the form; every
       cocktail of the kind whose place changes is saved with its new one, in turn, so no two share a place. */

    // The backend's closed list of accent colours (backend/src/domain/cocktails/accent-colour.ts), in its order, with
    // the words the panel shows for each. Copied, as the panel can't read it: keep them in step. The base spirits are
    // a list the admin keeps (#58), at the top of this section: the form offers them as last loaded ([#58 base spirits] below)
    const ACCENT_COLOURS = [['garden', 'Зелен'], ['curacao', 'Син'], ['berry', 'Червен'], ['hibiscus', 'Розов'], ['amber', 'Кехлибарен'], ['champagne', 'Шампанско']];

    const ckForm = $('#cocktail-form');
    const ck = ckForm.elements;
    const said = $('#cocktails-said');
    const formErr = $('#cocktail-form-err');
    const preview = $('#ck-preview');

    options({ select: ck.accentColour, list: ACCENT_COLOURS });

    // The backend names a wrong field by its path in the body (details[].field); the panel uses the same names
    const texts = ({ field, noun }) =>
      bilingualFields({ inputs: ck, name: field, say: `Напиши ${noun} на двата езика.`, sayEach: lang => `Напиши ${noun} ${lang}.` });
    const PHOTO_ALT = 'Опиши снимката';
    const COCKTAIL_FIELDS = {
      name: { input: ck.name, message: 'Напиши името.' },
      slug: { input: ck.slug, message: 'Напиши адреса: латински малки букви и цифри, с тире между думите, например negroni-bianco.' },
      ...texts({ field: 'slogan', noun: 'слогана' }),
      ...texts({ field: 'description', noun: 'описанието' }),
      ...texts({ field: 'ingredients', noun: 'съставките' }),
      baseSpirit: { input: ck.baseSpirit, message: 'Избери основата.' },
      accentColour: { input: ck.accentColour, message: 'Избери цвета.' },
      volumeMl: { input: ck.volumeMl, message: 'Напиши обема в милилитри, цяло число, например 280.' },
      price: { input: ck.price, message: 'Напиши цената в евро, например 8 или 8,50.' },
      position: { input: ck.position, message: 'Напиши мястото в реда: цяло число, 1 или повече.' },
      file: { input: ck.file, message: 'Избери снимка: JPEG, PNG или WebP, до 10 MB.' },
      ...bilingualFields({ inputs: ck, name: 'alt', say: `${PHOTO_ALT} на двата езика.`, sayEach: lang => `${PHOTO_ALT} ${lang}.` }),
      featured: { input: ck.featured, message: 'Отметни или махни отметката.' },
      hidden: { input: ck.hidden, message: 'Отметни или махни отметката.' }
    };

    // the cocktails as last loaded, the signature ones then the classic ones, each in its order; the one the form
    // changes (null: the form adds a new one)
    let cocktails = [];
    let editing = null;
    let cocktailsLoaded = false;   // whether `cocktails` is the backend's yet: the bases say how many are on each (#58)
    // the cocktails of one kind (signature: true or false), in their order
    const ofKind = signature => cocktails.filter(c => c.signature === signature);
    // a cocktail's place in its kind's list as shown, from 1: its position may be higher, as a delete leaves a gap
    const placeOf = cocktail => ofKind(cocktail.signature).findIndex(c => c.id === cocktail.id) + 1 || '';
    // a whole number typed in a box ('280'), or undefined
    const wholeNumber = text => (/^\d{1,6}$/.test(text.trim()) ? Number(text.trim()) : undefined);
    /** What PUT /admin/cocktails/:id takes, from a cocktail as the backend lists it, with `changes`. */
    const detailsOf = ({ cocktail: { id, photo, ...details }, changes = {} }) => ({ ...details, ...changes });

    /* ---- the kind: the form shows only what the chosen kind needs ---- */
    const chosenSignature = () => ck.kind.value === 'signature';
    function showKind() {
      ckForm.querySelectorAll('[data-signature-only]').forEach(part => { part.hidden = !chosenSignature(); });
    }
    ckForm.querySelectorAll('input[name="kind"]').forEach(radio => radio.addEventListener('change', () => {
      showKind();
      // a cocktail changed to the other kind goes last among that kind, unless a place is typed
      if (editing) ck.position.value = editing.signature === chosenSignature() ? placeOf(editing) : '';
    }));

    /* ---- the address: for a new cocktail, filled in from the name until the admin types one ---- */
    const keepSlug = slugFollows({ name: ck.name, slug: ck.slug });

    /* ---- the photo: the one chosen, or the one the cocktail has, shown as the site shows it ---- */
    const showPhoto = photoThumbnail({ input: ck.file, img: preview, current: () => editing && editing.photo, withPhoto: $('#ck-alt') });

    /** Put the form in "change this cocktail" mode with what it holds, or back to an empty new one (null). */
    function showInForm(cocktail) {
      editing = cocktail;
      keepSlug(Boolean(cocktail));   // an existing cocktail's address stays as it is: links lead to it
      clearMessages(ckForm);
      ckForm.reset();
      if (cocktail) {
        ck.kind.value = cocktail.signature ? 'signature' : 'classic';
        ck.name.value = cocktail.name;
        ck.slug.value = cocktail.slug;
        // a classic one has no slogan, description or accent colour: their boxes stay as a new one's
        for (const field of ['slogan', 'description', 'ingredients']) {
          for (const lang of ['bg', 'en']) ck[`${field}.${lang}`].value = cocktail[field] ? cocktail[field][lang] : '';
        }
        ck.baseSpirit.value = cocktail.baseSpirit;
        if (cocktail.accentColour) ck.accentColour.value = cocktail.accentColour;
        ck.volumeMl.value = cocktail.volumeMl;
        ck.price.value = euros(cocktail.price);
        ck.position.value = placeOf(cocktail);
        ck.featured.checked = cocktail.featured;
        ck.hidden.checked = cocktail.hidden;
        if (cocktail.photo) { ck['alt.bg'].value = cocktail.photo.alt.bg; ck['alt.en'].value = cocktail.photo.alt.en; }
      }
      showKind();
      showPhoto();
      showFormMode();
      if (cocktail) {
        ckForm.scrollIntoView({ block: 'start' });
        ck.name.focus();
      }
    }

    function showFormMode() {
      $('#cocktail-form-h').textContent = editing ? 'Промяна на коктейл' : 'Нов коктейл';
      ckForm.querySelector('[type="submit"]').textContent = editing ? 'Запази промените' : 'Добави коктейл';
      ckForm.querySelector('[data-cancel-edit]').hidden = !editing;
    }

    ckForm.querySelector('[data-cancel-edit]').addEventListener('click', () => showInForm(null));

    /**
     * What the form holds, as the backend takes it: { details, place, file, alt }, and `toFix`, the fields the panel can
     * see are wrong without asking the backend, by the backend's names, in the form's order, so the admin fixes
     * everything in one pass. Only what the chosen kind needs is read: a classic one goes with no slogan, description,
     * accent colour or photo, and off the home page. A signature one needs its photo: the one it has, or one chosen. A
     * price that can't be read is never sent: it would have to become a guess. `place` is where it goes in its kind's
     * list, from 1 (Infinity: last); save() turns it into a position.
     */
    function readForm() {
      const text = name => ck[name].value.trim();
      const pair = field => ({ bg: text(`${field}.bg`), en: text(`${field}.en`) });
      const signature = chosenSignature();
      const file = signature ? ck.file.files[0] || null : null;
      const hasPhoto = Boolean(file || (signature && editing && editing.photo));
      const price = eurosToCents(ck.price.value);
      const volumeMl = wholeNumber(ck.volumeMl.value);
      // with no place given, it goes last (a new one, or one moved there)
      const place = ck.position.value.trim() === '' ? Infinity : wholeNumber(ck.position.value);
      const details = {
        slug: text('slug'), name: text('name'), signature,
        slogan: signature ? pair('slogan') : null, description: signature ? pair('description') : null,
        ingredients: pair('ingredients'), baseSpirit: ck.baseSpirit.value, volumeMl, price,
        accentColour: signature ? ck.accentColour.value : null,
        featured: signature && ck.featured.checked, hidden: ck.hidden.checked
      };
      const alt = pair('alt');
      const unwritten = fields => fields.flatMap(field => ['bg', 'en'].filter(lang => !details[field][lang]).map(lang => `${field}.${lang}`));
      const toFix = [
        !details.name && 'name',
        !SLUG.test(details.slug) && 'slug',
        ...unwritten(signature ? ['slogan', 'description', 'ingredients'] : ['ingredients']),
        // none chosen: the one it had is no longer on the list (#58), or the list is empty
        !details.baseSpirit && 'baseSpirit',
        !(volumeMl > 0) && 'volumeMl',
        (price === null || price === undefined) && 'price',
        !(place > 0) && 'position',
        signature && !hasPhoto && 'file',
        ...(hasPhoto ? ['bg', 'en'].filter(lang => !alt[lang]).map(lang => `alt.${lang}`) : [])
      ].filter(Boolean);
      return { details, place, file, alt, toFix };
    }

    const putDetails = ({ id, details }) => callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${encodeURIComponent(id)}`, body: details });
    // each cocktail of `order` (one kind's list) saved at its place there (savePositions); resolves to the call that
    // failed, or null
    const renumber = async order => (await savePositions({
      order, save: ({ item, position }) => putDetails({ id: item.id, details: detailsOf({ cocktail: item, changes: { position } }) })
    })).failed;
    // the photo's words, as typed, differ from those it has
    const altChanged = alt => alt.bg !== editing.photo.alt.bg || alt.en !== editing.photo.alt.en;

    /**
     * Save what the form holds, in as many calls as it takes. Resolves to { done: 'added' | 'saved' }, or to the call
     * that failed ({ failed: res }) with what was saved before it, for the admin to be told:
     *   added       a new cocktail was added; from then on the form changes that one, so a second Save finishes the
     *               job rather than adding it twice
     *   kept        of a cocktail being changed, 'alt' (its photo's words, sent on their own before the rest)
     *   onlyOrder   the cocktail is saved in full; of the others of its kind, making room for it, not all have moved
     * A photo goes with the details, in the same call; once saved it leaves the form's file box: it is the cocktail's
     * now, and a second Save doesn't send it again.
     */
    async function save({ details: typed, place, file, alt }) {
      // its place among the others of its kind as listed (past the end: last); they make room for it once it is saved
      const others = ofKind(typed.signature).filter(c => !editing || c.id !== editing.id);
      const at = Math.min(place, others.length + 1) - 1;
      const details = { ...typed, position: at + 1 };
      const body = file ? uploadBody({ details, file, alt }) : details;
      let added = false, kept = '';
      if (!editing) {
        const res = await callAsAdmin({ method: 'POST', path: '/admin/cocktails', body });
        if (res.status !== 201) return { failed: res };
        editing = res.body;
        added = true;
      } else {
        // new words for the photo it keeps go on their own; with a new photo, they come with it
        if (!file && details.signature && editing.photo && altChanged(alt)) {
          const res = await callAsAdmin({ method: 'PUT', path: `/admin/cocktails/${encodeURIComponent(editing.id)}/photo/alt`, body: alt });
          if (res.status !== 200) return { failed: res };
          editing = res.body;
          kept = 'alt';
        }
        const res = await putDetails({ id: editing.id, details: body });
        if (res.status !== 200) return { failed: res, kept };
        editing = res.body;
      }
      if (file) ck.file.value = '';
      const failed = await renumber([...others.slice(0, at), details, ...others.slice(at)]);
      if (failed) return { failed, added, onlyOrder: true };
      return { done: added ? 'added' : 'saved' };
    }

    /**
     * Why a save didn't go through: the backend's names of the fields to mark ({ fields }), one field and what to say
     * under it ({ field, message }), or for the whole form the end of a sentence ({ reason }) or a sentence of its own
     * ({ sentence }, and gone: true when the cocktail is deleted).
     */
    function whyNotSaved(res) {
      const code = codeOf(res);
      if (code === 'VALIDATION_FAILED' && res.body.details && res.body.details.some(d => COCKTAIL_FIELDS[d.field])) return { fields: res.body.details.map(d => d.field) };
      if (code === 'DUPLICATE_SLUG') return { field: 'slug', message: 'Друг коктейл вече е с този адрес. Избери друг.' };
      if (code === 'SIGNATURE_WITHOUT_PHOTO') return { field: 'file', message: COCKTAIL_FIELDS.file.message };
      const refused = uploadRefusal({ res, words: { it: 'Снимката', smaller: 'по-малка' } });
      if (refused) return { field: 'file', message: refused };
      if (code === 'COCKTAIL_NOT_FOUND') return { sentence: 'Този коктейл вече е изтрит. Написаното остава: можеш да го добавиш като нов.', gone: true };
      // the backend may have saved it before the time ran out: the list shows whether it did, and what was typed stays
      if (res.timedOut) return { sentence: NOT_SURE_SAVED };
      return { reason: failureReason(res.status) };
    }

    // What a Save that failed partway had saved, said first so the admin isn't told that nothing was, and what it hadn't
    const SAVED_FIRST = {
      alt: { saved: 'Описанието на снимката е запазено', rest: 'останалото не е' }
    };

    /** The sentence under the form for a Save that didn't go through (save()'s answer): what it had saved, and why not the rest. */
    function notSavedSentence({ result, why }) {
      const first = SAVED_FIRST[result.kept];
      if (!first) return why.reason ? `Не е запазено: ${why.reason}` : why.sentence || '';   // or the marked fields say it
      // with no answer in time, or the cocktail gone, what became of the rest can't be told
      if (why.sentence) return `${first.saved}. ${why.sentence}`;
      return `${first.saved}, но ${first.rest}: ${why.reason || 'поправи отбелязаното и запази пак.'}`;
    }

    ckForm.addEventListener('submit', async e => {
      e.preventDefault();
      said.textContent = '';
      clearMessages(ckForm);
      const typed = readForm();
      if (typed.toFix.length) { showFieldErrors({ fields: COCKTAIL_FIELDS, names: typed.toFix }); return; }
      // made classic, a signature cocktail lets its photo go, for good: ask first
      if (editing && editing.photo && !typed.details.signature && !(await confirmDelete(`снимката на „${editing.name}“`))) return;
      const result = await busy({ form: ckForm, work: () => save(typed) });
      if (result.done) {
        said.textContent = result.done === 'added' ? 'Коктейлът е добавен.' : 'Коктейлът е запазен.';
        showInForm(null);
        loadCocktails();
        return;
      }
      if (result.onlyOrder) {
        // the call that failed is another cocktail's: nothing in this form is wrong. The form keeps this one, so a second
        // Save moves the others still to move
        showFormMode();
        showPhoto();
        formErr.textContent = `${result.added ? 'Коктейлът е добавен, но редът не е запазен' : 'Коктейлът е запазен, но редът не е'}: ${failureReason(result.failed.status)}`;
        loadCocktails();
        return;
      }
      const why = whyNotSaved(result.failed);
      if (why.gone) editing = null;   // deleted meanwhile (another tab, another phone): what was typed can be added anew
      showFormMode();
      showPhoto();
      if (why.fields) showFieldErrors({ fields: COCKTAIL_FIELDS, names: why.fields });
      // a base refused is one deleted meanwhile (another tab, another phone): «Основа» then offers the list as it is now
      if (why.fields && why.fields.includes('baseSpirit')) loadBaseSpirits();
      if (why.field) showFieldErrors({ fields: { [why.field]: { input: COCKTAIL_FIELDS[why.field].input, message: why.message } }, names: [why.field] });
      formErr.textContent = notSavedSentence({ result, why });
      if (result.kept || why.gone || result.failed.timedOut) loadCocktails();
    });

    /* ---- the lists, one per kind ---- */
    let moving = false;
    const listOf = signature => $(signature ? '#cocktail-list' : '#classic-list');

    /** Move `cocktail` one place up (-1) or down (1) among its kind, saving every cocktail of the kind whose place changes. */
    async function move({ cocktail, by }) {
      const order = ofKind(cocktail.signature);
      const from = order.findIndex(c => c.id === cocktail.id), to = from + by;
      if (moving || from < 0 || to < 0 || to >= order.length) return;
      [order[from], order[to]] = [order[to], order[from]];
      moving = true;
      said.textContent = '';
      const failed = await renumber(order);
      said.textContent = failed ? `Редът не е запазен: ${failureReason(failed.status)}` : 'Редът е запазен.';
      await loadCocktails();
      moving = false;
      // the list is rebuilt: the keyboard goes on from the same arrow of the cocktail moved, where it still can
      const moved = listOf(cocktail.signature).querySelector(`[data-id="${cocktail.id}"]`);
      if (!focusArrow({ row: moved, by })) said.focus();
    }

    async function deleteCocktail(cocktail) {
      if (!(await confirmDelete(`„${cocktail.name}“`))) return;
      const res = await callAsAdmin({ method: 'DELETE', path: `/admin/cocktails/${encodeURIComponent(cocktail.id)}` });
      // COCKTAIL_NOT_FOUND: it was already gone, which is what the admin wanted
      if (res.status === 204 || codeOf(res) === 'COCKTAIL_NOT_FOUND') {
        said.textContent = 'Коктейлът е изтрит.';
        if (editing && editing.id === cocktail.id) showInForm(null);
      } else {
        said.textContent = `Не е изтрит: ${failureReason(res.status)}`;
      }
      // the list is rebuilt next, taking with it the button that had the focus: the keyboard goes on from the answer
      said.focus();
      loadCocktails();
    }

    /** A row of a list; `first` and `last` say which way it can't move. */
    function cocktailRow({ cocktail, first, last }) {
      // each button says which cocktail it acts on, for a screen reader going from button to button
      const which = ` „${cocktail.name}“`;
      const arrow = ({ direction, disabled }) =>
        moveButton({ direction, name: cocktail.name, disabled, onClick: () => move({ cocktail, by: direction === 'up' ? -1 : 1 }) });
      const marks = [cocktail.hidden && 'скрит', cocktail.featured && 'в началната страница'].filter(Boolean);
      const li = el('li', cocktail.hidden ? 'is-hidden' : '',
        el('span', 'ad-ck-title', el('span', 'ad-ck-name', cocktail.name), marks.length ? el('span', 'ad-ck-marks', ` ${marks.join(' · ')}`) : ''),
        el('span', 'ad-ck-meta', `${spiritLabel(cocktail.baseSpirit)} · ${cocktail.volumeMl} ml · ${euros(cocktail.price)} €`),
        el('span', 'ad-ck-acts',
          el('span', 'ad-moves', arrow({ direction: 'up', disabled: first }), arrow({ direction: 'down', disabled: last })),
          button({ label: 'Промени', screenReaderText: which, onClick: () => showInForm(cocktail) }),
          button({ label: 'Изтрий', screenReaderText: which, onClick: () => deleteCocktail(cocktail) })));
      li.dataset.id = cocktail.id;
      return li;
    }

    /** Show one kind's list, in its order, as the backend gives it. */
    function showList(signature) {
      const kind = ofKind(signature);
      listOf(signature).replaceChildren(...kind.map((cocktail, i) => cocktailRow({ cocktail, first: i === 0, last: i === kind.length - 1 })));
    }

    /** Fetch the cocktails and show the two lists. */
    async function loadCocktails() {
      const box = $('#cocktail-lists');
      box.setAttribute('aria-busy', 'true');
      const res = await callAsAdmin({ method: 'GET', path: '/admin/cocktails' });
      box.removeAttribute('aria-busy');
      const loaded = res.status === 200;
      $('#cocktails-load-err').textContent = loaded ? '' : `Коктейлите не се заредиха: ${failureReason(res.status)}`;
      $('#cocktails-retry').hidden = loaded;
      if (!loaded) return;
      cocktails = res.body;
      cocktailsLoaded = true;
      showList(true);
      showList(false);
      $('#classic-list-none').hidden = ofKind(false).length > 0;
      showBases();   // each base says how many cocktails are on it
    }

    $('#cocktails-retry button').addEventListener('click', loadCocktails);

    // Signing out: the form back to a new cocktail, the lists and the last answer gone
    function clearCocktails() {
      cocktails = [];
      cocktailsLoaded = false;
      showInForm(null);
      $('#cocktail-list').replaceChildren();
      $('#classic-list').replaceChildren();
      $('#classic-list-none').hidden = true;
      said.textContent = '';
    }

    // [#58 base spirits] the bases a cocktail is built on, a list the admin keeps at the top of this section
    /* GET /admin/base-spirits lists them in the menu's order (its filter's chips): [{ id, name: { bg, en }, position }].
       A new one goes last; PUT /admin/base-spirits/:id saves one whole, its name in both languages and its position
       (from 1). Moving one saves each whose place changed, in turn, as Categories do. The cocktail form's «Основа»
       offers them in that order, and each cocktail's row names its own: both follow every change here, and every load.
       The backend refuses to delete one a cocktail is on, hidden ones too (BASE_SPIRIT_IN_USE): the panel names them,
       as far as it knows them, for the admin to move to another base first. A new base shows on the menu once a
       cocktail is on it. */
    const baseForm = $('#base-form');
    const bf = baseForm.elements;
    const baseSaid = $('#bases-said');
    const baseList = $('#base-list');

    let baseSpirits = [];        // as last loaded
    let editingBase = null;      // the base the form renames, or null for a new one
    let basesLoaded = false;     // whether `baseSpirits` is the backend's yet: until then the list says nothing of none
    const basesLock = { busy: false }; // a move is being saved: the arrows wait till the list is reloaded

    // a cocktail's base by name ('Водка'); «—» for one not on the list (the bases didn't load, or it was deleted
    // meanwhile): the admin never sees an id
    const spiritLabel = id => { const base = baseSpirits.find(b => b.id === id); return base ? base.name.bg : '—'; };
    // the cocktails on `base`, hidden ones too, as last loaded
    const cocktailsOn = base => cocktails.filter(c => c.baseSpirit === base.id);
    const saveBase = ({ id, name, position }) => callAsAdmin({ method: 'PUT', path: `/admin/base-spirits/${encodeURIComponent(id)}`, body: { name, position } });
    // (#62 moved andList to the shared helpers, for the Sections' refusal too)
    const BASE_FIELDS = bilingualFields({ inputs: bf, name: 'name', say: 'Напиши името на двата езика.', sayEach: lang => `Напиши името ${lang}.` });

    /** «Основа» in the cocktail form offers the bases, in their order. What it had chosen stays chosen while it is on the
     *  list; a cocktail being changed whose base no longer is has none chosen, so a Save asks for one. */
    function offerBases() {
      const chosen = ck.baseSpirit.value;
      options({ select: ck.baseSpirit, list: baseSpirits.map(base => [base.id, base.name.bg]) });
      if (chosen || editing) ck.baseSpirit.value = chosen;
    }

    /** Fetch the bases and show them; «Основа» and the cocktails' rows follow. */
    async function loadBaseSpirits() {
      baseList.setAttribute('aria-busy', 'true');
      const res = await callAsAdmin({ method: 'GET', path: '/admin/base-spirits' });
      baseList.removeAttribute('aria-busy');
      const loaded = res.status === 200;
      $('#bases-load-err').textContent = loaded ? '' : `Основите не се заредиха: ${failureReason(res.status)}`;
      $('#bases-retry').hidden = loaded;
      if (!loaded) return;
      baseSpirits = res.body;
      basesLoaded = true;
      showBases();
      offerBases();
      showList(true);
      showList(false);
    }

    $('#bases-retry button').addEventListener('click', loadBaseSpirits);

    function showBases() {
      baseList.replaceChildren(...baseSpirits.map((base, i) => baseRow({ base, first: i === 0, last: i === baseSpirits.length - 1 })));
      $('#base-list-none').hidden = !basesLoaded || baseSpirits.length > 0;
    }

    /** A row of the list: the name in both languages, how many cocktails are on it, and its buttons. */
    function baseRow({ base, first, last }) {
      // each button says which base it acts on, for a screen reader going from button to button
      const which = ` „${base.name.bg}“`;
      const en = el('span', 'ad-cat-en', base.name.en);
      en.lang = 'en';
      const on = cocktailsOn(base).length;
      const li = el('li', '',
        el('span', 'ad-cat-name', base.name.bg, en),
        el('span', 'ad-cat-meta', !cocktailsLoaded ? '' : on ? `${on} ${on === 1 ? 'коктейл' : 'коктейла'}` : 'Без коктейли: менюто не я показва.'),
        el('span', 'ad-cat-acts',
          el('span', 'ad-moves',
            moveButton({ direction: 'up', name: base.name.bg, disabled: first, onClick: () => moveBase({ base, by: -1 }) }),
            moveButton({ direction: 'down', name: base.name.bg, disabled: last, onClick: () => moveBase({ base, by: 1 }) })),
          button({ label: 'Промени', screenReaderText: which, onClick: () => showBaseInForm(base) }),
          button({ label: 'Изтрий', screenReaderText: which, onClick: () => deleteBase(base) })));
      li.dataset.base = base.id;
      return li;
    }

    /** Put the form in "rename this base" mode with its name, or back to an empty new one (null). */
    function showBaseInForm(base) {
      editingBase = base;
      clearMessages(baseForm);
      baseForm.reset();
      if (base) {
        bf['name.bg'].value = base.name.bg;
        bf['name.en'].value = base.name.en;
      }
      showBaseFormMode();
      if (base) bf['name.bg'].focus();
    }

    function showBaseFormMode() {
      $('#base-form-h').textContent = editingBase ? 'Промяна на основа' : 'Нова основа';
      baseForm.querySelector('[type="submit"]').textContent = editingBase ? 'Запази основата' : 'Добави основа';
      baseForm.querySelector('[data-cancel-edit]').hidden = !editingBase;
    }

    baseForm.querySelector('[data-cancel-edit]').addEventListener('click', () => showBaseInForm(null));

    baseForm.addEventListener('submit', async e => {
      e.preventDefault();
      baseSaid.textContent = '';
      clearMessages(baseForm);
      const name = { bg: bf['name.bg'].value.trim(), en: bf['name.en'].value.trim() };
      const toFix = ['bg', 'en'].filter(lang => !name[lang]).map(lang => `name.${lang}`);
      if (toFix.length) { showFieldErrors({ fields: BASE_FIELDS, names: toFix }); return; }
      // a renamed one keeps its place as last loaded (it may have been moved since the form opened); a new one goes last
      const loaded = editingBase && baseSpirits.find(b => b.id === editingBase.id);
      const position = loaded ? loaded.position : Math.max(0, ...baseSpirits.map(b => b.position)) + 1;
      const res = await busy({
        form: baseForm,
        work: () => (editingBase
          ? saveBase({ id: editingBase.id, name, position })
          : callAsAdmin({ method: 'POST', path: '/admin/base-spirits', body: { name, position } }))
      });
      const err = $('#base-form-err');
      if (res.status === 200 || res.status === 201) {
        baseSaid.textContent = editingBase ? 'Основата е запазена.' : 'Основата е добавена.';
        showBaseInForm(null);
        loadBaseSpirits();
      } else if (codeOf(res) === 'VALIDATION_FAILED' && res.body.details) {
        if (!showFieldErrors({ fields: BASE_FIELDS, names: res.body.details.map(d => d.field) })) err.textContent = `Не е запазено: ${failureReason(res.status)}`;
      } else if (codeOf(res) === 'BASE_SPIRIT_NOT_FOUND') {
        // deleted meanwhile (another tab, another phone): what was typed stays, and can be added as a new base
        editingBase = null;
        showBaseFormMode();
        err.textContent = 'Тази основа вече е изтрита. Написаното остава: можеш да я добавиш като нова.';
        loadBaseSpirits();
      } else if (res.timedOut) {
        err.textContent = NOT_SURE_SAVED;
        loadBaseSpirits();
      } else {
        err.textContent = `Не е запазено: ${failureReason(res.status)}`;
      }
    });

    /** One place up (by -1) or down (by 1), each base saved whole (moveInOrder). */
    function moveBase({ base, by }) {
      return moveInOrder({
        list: baseSpirits,
        one: base,
        by,
        lock: basesLock,
        save: saveBase,
        said: baseSaid,
        what: 'Подредбата на основите',
        reload: loadBaseSpirits,
        rowOf: () => [...baseList.children].find(li => li.dataset.base === base.id),
        // no row with an arrow on (deleted meanwhile, or the only base left): the keyboard goes on from the answer
        elseFocus: baseSaid
      });
    }

    /** Why a base wasn't deleted: the cocktails on it, by name, as far as the panel knows them. */
    function inUseSentence(base) {
      const names = cocktailsOn(base).map(c => `„${c.name}“`);
      const on = names.length === 0 ? 'на нея има коктейл. Сложи го'
        : names.length === 1 ? `на нея е ${names[0]}. Сложи го` : `на нея са ${andList(names)}. Сложи ги`;
      return `Основата „${base.name.bg}“ не е изтрита: ${on} на друга основа и опитай пак.`;
    }

    async function deleteBase(base) {
      if (!(await confirmDelete(`основата „${base.name.bg}“`))) return;
      const res = await callAsAdmin({ method: 'DELETE', path: `/admin/base-spirits/${encodeURIComponent(base.id)}` });
      // BASE_SPIRIT_NOT_FOUND: it was already gone, which is what the admin wanted
      const gone = res.status === 204 || codeOf(res) === 'BASE_SPIRIT_NOT_FOUND';
      const inUse = codeOf(res) === 'BASE_SPIRIT_IN_USE';
      if (gone && editingBase && editingBase.id === base.id) showBaseInForm(null);
      baseSaid.textContent = gone ? 'Основата е изтрита.'
        : inUse ? inUseSentence(base) : `Не е изтрита: ${failureReason(res.status)}`;
      // the list is rebuilt next, taking with it the button that had the focus: the keyboard goes on from the answer
      baseSaid.focus();
      loadBaseSpirits();
      // on a cocktail this tab hasn't seen yet, perhaps: the list below shows it
      if (inUse) loadCocktails();
    }

    // Signing out: the form back to a new base, the list and the last answer gone
    function clearBaseSpirits() {
      baseSpirits = [];
      basesLoaded = false;
      showBaseInForm(null);
      baseList.replaceChildren();
      $('#base-list-none').hidden = true;
      baseSaid.textContent = '';
      offerBases();
    }
    // [/#58 base spirits]

    showKind();
    showPhoto();
    registerSection({
      id: 'cocktails',
      // the bases first or the cocktails first, whichever answers: each draws what it can, and again once both are in
      load: () => Promise.all([loadBaseSpirits(), loadCocktails()]),
      clear: () => { clearCocktails(); clearBaseSpirits(); }
    });
  }
  // [/#41 cocktails]

  // [#47 special nights] the Special nights section: each night's title, short text, Banner and (#48) menu
  {
    /* GET /admin/special-nights lists every night, by its Bulgarian title:
         [{ id, title: { bg, en }, shortText: { bg, en } | null,
            menu: { ownGroups: [{ id, name: { bg, en }, servingSize: { bg, en } | null, items: [{ id, name, note, price, hidden }] }],
                    picks: [{ kind: 'cocktail' | 'category', id, nightPrice: cents | null }] },
            showsRegularMenu: boolean, banner: { path, width, height, alt: { bg, en } }, on: boolean }]
       A night always has its Banner. One form adds a night, or changes the one picked from the list, and every Save is
       one call: a new night comes with its Banner, in one form upload; a change sends a new Banner the same way, or keeps
       the one it has and sends its words as the boxes hold them, as JSON ({ title, shortText, menu, showsRegularMenu,
       alt }). «Дублирай» adds a copy of a night, its Banner a file of its own; «Изтрий» deletes one, its Banner with it.
       Switching (#49): «Включи» switches a night on (POST /admin/special-nights/:id/on), in place of the one that is on,
       if any, once the admin says yes to the swap; «Изключи» switches it off (…/off). One night is on at a time; one
       with nothing on its menu (no line, no pick, and the regular menu not shown under it, #59) can't be, and the one
       that is can't be deleted (its «Изтрий» is off, and says why) nor saved with nothing on its menu. While one is on,
       the strip across the top of every section says so, with its own «Изключи» ([#49 special night strip], below and
       in admin/index.html and admin.css): the list, loaded at sign-in and after every change here, says which night is
       on.
       Previewing (#50): «Преглед» opens the menu page in a new tab, showing the night as guests would see it were it on,
       whether it is or not; the page reads it with the panel's Session (GET /admin/special-nights/:id/preview).
       The menu (#48) is saved with the rest of the night, whole, as the backend keeps it: its own groups, each with its
       items (the Categories' rows, menuItemsEditor), a group or item sent with its id staying that one and a new one going
       with id null; and its picks from the bar's menu, by id, each part in its own order: the signature cocktails, the
       classic ones, the categories, the order guests see them in. A picked cocktail may have a price for the night. What
       the bar's menu holds comes from GET /admin/cocktails and GET /admin/categories, loaded with the list, and again
       each time the admin comes back to this section from another; the Sections' names, which the category picker
       groups the categories under, from GET /admin/sections, with them (#62).
       The regular menu under the night's own (#59): «Покажи и редовното меню», a box ticked or not, saved with the rest
       as showsRegularMenu (always sent: a backend from before #59 drops it unread, so there the box does nothing; the
       backend goes out first, backend/ARCHITECTURE.md). Guests then see the bar's menu under the night's, less what
       the night picks; a night with it ticked may be on with nothing else on its menu. «Дублирай» keeps it. */
    const form = $('#night-form');
    const field = form.elements;
    const said = $('#nights-said');
    const formErr = $('#night-form-err');

    // The backend names a wrong field by its path in the body (details[].field); the panel uses the same names
    const texts = text => bilingualFields({ inputs: field, ...text });
    const NIGHT_FIELDS = {
      ...texts({ name: 'title', say: 'Напиши заглавието на двата езика.', sayEach: lang => `Напиши заглавието ${lang}.` }),
      // a short text is in both languages or in none: one alone can't be kept
      ...texts({ name: 'shortText', say: 'Напиши краткия текст на двата езика, или изтрий и двата.', sayEach: lang => `Напиши краткия текст и ${lang}, или изтрий и двата.` }),
      file: { input: field.file, message: 'Избери банер: JPEG, PNG или WebP, до 10 MB.' },
      ...texts({ name: 'alt', say: 'Опиши банера на двата езика.', sayEach: lang => `Опиши банера ${lang}.` })
    };
    // how the shared upload messages say it of a Banner
    const BANNER_WORDS = { it: 'Банерът', smaller: 'по-малък' };

    // the night the form changes (null: the form adds a new one)
    let editing = null;

    /* ---- the Banner: the one chosen, or the one the night has, shown whole ---- */
    const showBanner = photoThumbnail({ input: field.file, img: $('#sn-banner-thumb'), current: () => editing && editing.banner, withPhoto: $('#sn-alt') });

    /* ---- the bar's menu, as last loaded: what can be picked, by kind of pick ('cocktail', 'category'), then by id;
       and the Sections, in their order, that the categories are in (#62) ---- */
    const NONE_LOADED = () => ({ cocktail: new Map(), category: new Map(), sections: [] });
    let regular = NONE_LOADED();
    // a Section's name, by its id; '' for one gone
    const sectionName = id => { const found = regular.sections.find(s => s.id === id); return found ? found.name.bg : ''; };

    /**
     * Fetch the bar's cocktails, categories and Sections, for the pickers to offer and the picks to be named by.
     * Resolves to the status of the answer: 200 once all three came, or the status of one that didn't.
     */
    async function loadRegularMenu() {
      const [cocktails, categories, sections] = await Promise.all([
        callAsAdmin({ method: 'GET', path: '/admin/cocktails' }),
        callAsAdmin({ method: 'GET', path: '/admin/categories' }),
        callAsAdmin({ method: 'GET', path: '/admin/sections' })
      ]);
      const failed = [cocktails, categories, sections].find(res => res.status !== 200);
      if (failed) return failed.status;
      regular = {
        cocktail: new Map(cocktails.body.map(c => [c.id, c])),
        category: new Map(categories.body.map(c => [c.id, c])),
        sections: sections.body
      };
      return 200;
    }

    /**
     * The bar's menu fetched again as the admin comes back to this section, the night's menu busy meanwhile: a cocktail
     * or category added or deleted in another section since is offered, or let go, at once, so a save never sends a pick
     * of something gone. One that fails keeps the copy there is (a save then says what is gone).
     */
    async function refreshRegularMenu() {
      const box = $('#sn-menu');
      box.setAttribute('aria-busy', 'true');
      const status = await loadRegularMenu();
      box.removeAttribute('aria-busy');
      if (status === 200) showPicks();
    }
    addEventListener('hashchange', () => { if (signedInOnScreen && location.hash === '#special-nights') refreshRegularMenu(); });

    /* ---- the menu's own groups: each with its name, its serving size and its items ---- */
    const groupList = $('#sn-groups');
    const addGroupButton = form.querySelector('[data-add-group]');
    let groups = [];          // { key, id, name: { bg, en }, servingSize: { bg, en }, inputs, items (menuItemsEditor), li, place() }
    let nextGroupKey = 0;
    const groupName = group => group.name.bg.trim() || 'нова група';

    /**
     * One group's fields, as a draft that keeps its own row: a move only puts the rows in another order, so nothing typed
     * in a group (its items included) is lost. place(index) names it by its place, and sets its arrows for it.
     */
    function groupDraft(group) {
      const key = nextGroupKey++;
      const draft = {
        key,
        id: group ? group.id : null,
        name: group ? { ...group.name } : { bg: '', en: '' },
        servingSize: group && group.servingSize ? { ...group.servingSize } : { bg: '', en: '' },
        inputs: {}
      };
      const box = ({ name, ...rest }) => {
        const [part, language] = name.split('.');
        const onInput = value => { draft[part][language] = value; if (name === 'name.bg') renamed(); };
        const { field: placed, input } = inputField({ id: `sn-g${key}-${name.replace('.', '-')}`, value: draft[part][language], onInput, ...rest });
        draft.inputs[name] = input;
        return placed;
      };
      const servingHint = `sn-g${key}-serving-hint`;
      const controls = rowControls({
        removeLabel: 'Премахни групата',
        // the group's own arrows, not its items'
        move: by => moveInList({ list: groups, one: draft, by, show: showGroups, rowAt: () => draft.li.querySelector('.ad-own-end') }),
        remove: () => removeFromList({ list: groups, one: draft, show: showGroups, focusAt: at => groups[at].inputs['name.bg'], none: addGroupButton })
      });
      const itemsHeading = Object.assign(el('h5', 'ad-h4', 'Редове'), { id: `sn-g${key}-items-h` });
      const itemList = el('ol', 'ad-item-list');
      itemList.setAttribute('aria-labelledby', itemsHeading.id);
      const addItem = Object.assign(el('button', 'ad-quiet', 'Добави ред'), { type: 'button' });
      draft.items = menuItemsEditor({ list: itemList, addButton: addItem, idPrefix: `sn-g${key}-item` });
      draft.items.show(group ? group.items : []);
      let index = 0;
      // what names the group for a screen reader follows its place and its Bulgarian name as it is typed
      function renamed() {
        controls.name({ legend: `Група ${index + 1}. ${groupName(draft)}`, name: groupName(draft) });
      }
      draft.place = at => {
        index = at;
        controls.place({ index: at, count: groups.length });
        renamed();
      };
      draft.li = el('li', '', el('fieldset', 'ad-item ad-own-group', controls.legend,
        el('div', 'ad-grid',
          box({ name: 'name.bg', label: 'Име на групата на български' }),
          box({ name: 'name.en', label: 'Име на групата на английски', lang: 'en' }),
          box({ name: 'servingSize.bg', label: 'Мярка на български', hint: servingHint }),
          box({ name: 'servingSize.en', label: 'Мярка на английски', lang: 'en', hint: servingHint }),
          Object.assign(el('p', 'ad-hint ad-wide', 'Например 50 ml. Празно: без мярка.'), { id: servingHint })),
        el('div', 'ad-items', itemsHeading, itemList, el('p', 'ad-actions', addItem)),
        el('div', 'ad-item-end ad-own-end', el('span', 'ad-moves', controls.up, controls.down), controls.removeButton)));
      return draft;
    }

    /** The groups' rows in their order, each named by its place. */
    function showGroups() {
      groupList.replaceChildren(...groups.map(group => group.li));
      groups.forEach((group, i) => group.place(i));
    }

    addGroupButton.addEventListener('click', () => {
      const draft = groupDraft(null);
      groups.push(draft);
      showGroups();
      draft.inputs['name.bg'].focus();
    });

    /* ---- the picks: three parts, each in its own order, saved one after another as guests see them ---- */
    const PARTS = ['signature', 'classic', 'category'];
    let picks = { signature: [], classic: [], category: [] };   // each: { kind, id, nightPrice (as typed), input }
    /**
     * What differs between the two kinds of pick, by kind: the picker that offers them (its <select>, what it says when
     * nothing is chosen, its groups of options, made each time from what is loaded, and each option's words); the part
     * of the night's menu one goes in; its name; what the bar's menu says of it, beside its name; and whether it can
     * have a price for the night.
     */
    const KINDS = {
      cocktail: {
        select: '#sn-pick-cocktail',
        chooseFirst: 'Избери коктейл от списъка.',
        optionGroups: () => [['Авторски', c => c.signature], ['Класически', c => !c.signature]],
        option: c => (c.hidden ? `${c.name} (скрит)` : c.name),
        part: c => (c.signature ? 'signature' : 'classic'),
        name: c => c.name,
        // its own price, and that guests don't see it
        meta: c => [`${euros(c.price)} € в менюто`, c.hidden && 'скрит от сайта'].filter(Boolean).join(' · '),
        nightPrice: true
      },
      category: {
        select: '#sn-pick-category',
        chooseFirst: 'Избери категория от списъка.',
        // a group per Section, in their order, under its name as last loaded
        optionGroups: () => regular.sections.map(s => [s.name.bg, c => c.section === s.id]),
        option: c => c.name.bg,
        part: () => 'category',
        name: c => c.name.bg,
        // its Section
        meta: c => sectionName(c.section),
        nightPrice: false
      }
    };
    const pickedOne = draft => regular[draft.kind].get(draft.id);
    const partOf = ({ kind, thing }) => KINDS[kind].part(thing);
    const pickName = draft => KINDS[draft.kind].name(pickedOne(draft));
    const pickMeta = draft => KINDS[draft.kind].meta(pickedOne(draft));
    // the picks as the backend takes them, in the order guests see the parts
    const inOrder = () => PARTS.flatMap(part => picks[part]);

    /** The picks of `menu` (a night's, as the backend gives it) by part. One of something the bar's menu no longer has is left out. */
    function setPicks(menuPicks) {
      picks = { signature: [], classic: [], category: [] };
      menuPicks.forEach(({ kind, id, nightPrice }) => {
        const draft = { kind, id, nightPrice: nightPrice === null ? '' : euros(nightPrice) };
        const thing = pickedOne(draft);
        if (thing) picks[partOf({ kind, thing })].push(draft);
      });
    }

    /** A pick's row: its name and what the menu says of it, a cocktail's price for the night, its arrows, «Махни». */
    function pickRow({ draft, part, index }) {
      const name = pickName(draft);
      const parts = [el('span', 'ad-pick-name', name, ' ', el('span', 'ad-pick-meta', pickMeta(draft)))];
      draft.input = null;
      if (KINDS[draft.kind].nightPrice) {
        const { field: placed, input } = inputField({
          id: `sn-pick-${draft.id}-price`,
          label: ['Цена за вечерта', el('span', 'vh', ` на „${name}“`), ', €'],
          value: draft.nightPrice,
          inputMode: 'decimal',
          hint: 'sn-night-price-hint',
          onInput: value => { draft.nightPrice = value; }
        });
        placed.classList.add('ad-pick-price');
        draft.input = input;
        parts.push(placed);
      }
      parts.push(el('span', 'ad-pick-acts',
        el('span', 'ad-moves',
          moveButton({ direction: 'up', name, disabled: index === 0, onClick: () => movePick({ draft, part, by: -1 }) }),
          moveButton({ direction: 'down', name, disabled: index === picks[part].length - 1, onClick: () => movePick({ draft, part, by: 1 }) })),
        button({ label: 'Махни', screenReaderText: ` „${name}“`, onClick: () => unpick({ draft, part }) })));
      return el('li', '', ...parts);
    }

    /**
     * Each part's rows, a part with none hidden, and the pickers offering only what isn't picked yet. A pick of something
     * the bar's menu no longer has (deleted meanwhile, in another section) is let go, as the backend lets it go.
     */
    function showPicks() {
      PARTS.forEach(part => {
        picks[part] = picks[part].filter(pickedOne);
        $(`#sn-${part}`).replaceChildren(...picks[part].map((draft, index) => pickRow({ draft, part, index })));
        $(`#sn-part-${part}`).hidden = picks[part].length === 0;
      });
      showPickers();
    }

    // a part's rows, as drawn (its <ol>)
    const partRows = part => $(`#sn-${part}`).children;

    function movePick({ draft, part, by }) {
      moveInList({ list: picks[part], one: draft, by, show: showPicks, rowAt: at => partRows(part)[at] });
    }

    function unpick({ draft, part }) {
      removeFromList({
        list: picks[part], one: draft, show: showPicks,
        focusAt: at => partRows(part)[at].querySelector('button'),
        none: $(KINDS[draft.kind].select)
      });
    }

    /** The two pickers: what the bar's menu has and the night hasn't picked, by kind or section; hidden ones say so. */
    function showPickers() {
      const taken = new Set(inOrder().map(draft => `${draft.kind}:${draft.id}`));
      Object.entries(KINDS).forEach(([kind, { select, optionGroups, option }]) => {
        const free = [...regular[kind].values()].filter(thing => !taken.has(`${kind}:${thing.id}`));
        const optgroups = optionGroups().map(([word, belongs]) => {
          const box = el('optgroup', '');
          box.label = word;
          box.append(...free.filter(belongs).map(thing => Object.assign(el('option', '', option(thing)), { value: thing.id })));
          return box;
        }).filter(box => box.children.length > 0);
        $(select).replaceChildren(Object.assign(el('option', '', free.length ? 'Избери…' : 'Няма какво да се избере'), { value: '' }), ...optgroups);
      });
    }

    form.querySelectorAll('[data-pick]').forEach(add => add.addEventListener('click', () => {
      const kind = add.dataset.pick;
      const select = $(KINDS[kind].select);
      if (!select.value) {
        markInvalid({ input: select, message: KINDS[kind].chooseFirst });
        select.focus();
        return;
      }
      select.removeAttribute('aria-invalid');
      $(`#${select.id}-err`).textContent = '';
      const draft = { kind, id: select.value, nightPrice: '' };
      const part = partOf({ kind, thing: pickedOne(draft) });
      picks[part].push(draft);
      showPicks();
      select.focus();
    }));

    /** The menu's fields by the backend's names, with what to say next to each, for showFieldErrors. */
    function menuFields() {
      const fields = {};
      groups.forEach((group, g) => {
        const at = `menu.ownGroups.${g}`;
        const serving = 'Напиши мярката на двата езика, или остави и двете празни.';
        Object.assign(fields, {
          [at]: { input: group.inputs['name.bg'], message: 'Напиши групата: името ѝ на двата езика и редовете ѝ.' },
          [`${at}.id`]: { input: group.inputs['name.bg'], message: 'Тази група е премахната междувременно. Откажи промяната и опитай пак.' }
        },
        bilingualFields({ inputs: group.inputs, at, name: 'name', say: 'Напиши името на групата на двата езика.', sayEach: lang => `Напиши името на групата ${lang}.` }),
        bilingualFields({ inputs: group.inputs, at, name: 'servingSize', say: serving, sayEach: () => serving }),
        group.items.fields(`${at}.items`));
      });
      inOrder().forEach((draft, n) => {
        if (draft.input) fields[`menu.picks.${n}.nightPrice`] = { input: draft.input, message: 'Напиши цената за вечерта в евро, например 8 или 8,50, или остави празно за цената от менюто.' };
      });
      return fields;
    }

    /** The menu as the form holds it, as the backend takes it, and the backend's names of what is wrong in it, in the form's order. */
    function readMenu() {
      const toFix = [
        ...groups.flatMap((group, g) => [
          group.name.bg.trim() === '' && `menu.ownGroups.${g}.name.bg`,
          group.name.en.trim() === '' && `menu.ownGroups.${g}.name.en`,
          missingHalf({ pair: group.servingSize, prefix: `menu.ownGroups.${g}.servingSize` }),
          ...group.items.toFix(`menu.ownGroups.${g}.items`)
        ]),
        ...inOrder().map((draft, n) => eurosToCents(draft.nightPrice) === undefined && `menu.picks.${n}.nightPrice`)
      ].filter(Boolean);
      const menu = {
        ownGroups: groups.map(group => ({
          id: group.id,
          name: { ...group.name },
          servingSize: bothOrNone(group.servingSize),
          items: group.items.body()
        })),
        picks: inOrder().map(({ kind, id, nightPrice }) => ({ kind, id, nightPrice: eurosToCents(nightPrice) }))
      };
      return { menu, toFix };
    }

    /** The menu of `night` (a night as the backend gives it) in the form, or an empty one (null). */
    function showMenu(night) {
      groups = night ? night.menu.ownGroups.map(groupDraft) : [];
      showGroups();
      setPicks(night ? night.menu.picks : []);
      showPicks();
    }

    /** Put the form in "change this night" mode with what it holds, or back to an empty new one (null). */
    function showInForm(night) {
      editing = night;
      clearMessages(form);
      form.reset();
      if (night) {
        for (const lang of ['bg', 'en']) {
          field[`title.${lang}`].value = night.title[lang];
          field[`shortText.${lang}`].value = night.shortText ? night.shortText[lang] : '';
          field[`alt.${lang}`].value = night.banner.alt[lang];
        }
        field.showsRegularMenu.checked = night.showsRegularMenu === true;
      }
      showMenu(night);
      showBanner();
      showFormMode();
      if (night) {
        form.scrollIntoView({ block: 'start' });
        field['title.bg'].focus();
      }
    }

    function showFormMode() {
      $('#night-form-h').textContent = editing ? 'Промяна на специална вечер' : 'Нова специална вечер';
      form.querySelector('[type="submit"]').textContent = editing ? 'Запази промените' : 'Добави вечерта';
      form.querySelector('[data-cancel-edit]').hidden = !editing;
    }

    form.querySelector('[data-cancel-edit]').addEventListener('click', () => showInForm(null));

    /**
     * What the form holds, as the backend takes it: { details, file, alt }, and `toFix`, the fields the panel can see
     * are wrong without asking the backend, by the backend's names, in the form's order, so the admin fixes everything
     * in one pass. A new night needs its Banner chosen; one being changed has its own. A short text in one language
     * only is never sent: it would have to be dropped or made up; nor is a price that can't be read.
     */
    function readForm() {
      const pair = name => ({ bg: field[`${name}.bg`].value.trim(), en: field[`${name}.en`].value.trim() });
      const blank = ({ name, value }) => ['bg', 'en'].filter(lang => !value[lang]).map(lang => `${name}.${lang}`);
      const title = pair('title'), shortText = pair('shortText'), alt = pair('alt');
      const file = field.file.files[0] || null;
      const hasBanner = Boolean(file || editing);
      const halfText = Boolean(shortText.bg) !== Boolean(shortText.en);
      const { menu, toFix: menuToFix } = readMenu();
      const toFix = [
        ...blank({ name: 'title', value: title }),
        ...(halfText ? blank({ name: 'shortText', value: shortText }) : []),
        ...(hasBanner ? blank({ name: 'alt', value: alt }) : ['file']),
        ...menuToFix
      ];
      const showsRegularMenu = field.showsRegularMenu.checked;
      return { details: { title, shortText: shortText.bg ? shortText : null, menu, showsRegularMenu }, file, alt, toFix };
    }

    /** One call: a new night with its Banner; a change with a new Banner (a form upload) or with its own (JSON). */
    function save({ details, file, alt }) {
      if (!editing) return callAsAdmin({ method: 'POST', path: '/admin/special-nights', body: uploadBody({ details, file, alt }) });
      const body = file ? uploadBody({ details, file, alt }) : { ...details, alt };
      return callAsAdmin({ method: 'PUT', path: `/admin/special-nights/${encodeURIComponent(editing.id)}`, body });
    }

    /**
     * Why a save didn't go through: the backend's names of the fields to mark ({ fields }), one field and what to say
     * under it ({ field, message }), or a sentence for the whole form ({ sentence }, and gone: true when the night is
     * deleted).
     */
    function whyNotSaved(res) {
      const code = codeOf(res);
      const details = code === 'VALIDATION_FAILED' && res.body.details ? res.body.details : [];
      // something picked that the bar's menu no longer has: deleted meanwhile, in another tab
      const gonePick = details.map(d => /^menu\.picks\.(\d+)\.id$/.exec(d.field)).find(Boolean);
      if (gonePick) {
        const draft = inOrder()[Number(gonePick[1])];
        const name = draft && pickedOne(draft) ? `„${pickName(draft)}“` : 'Нещо от избраното';
        return { sentence: `${name} вече го няма в менюто на бара. Махни го и запази пак.` };
      }
      const fields = { ...NIGHT_FIELDS, ...menuFields() };
      if (details.some(d => fields[d.field])) return { fields: details.map(d => d.field) };
      const refused = uploadRefusal({ res, words: BANNER_WORDS });
      if (refused) return { field: 'file', message: refused };
      if (code === 'SPECIAL_NIGHT_NOT_FOUND') return { sentence: 'Тази вечер вече е изтрита. Написаното остава: можеш да я добавиш като нова, с банер.', gone: true };
      // the night is on, and its menu would be left empty (#49): the words switching on uses
      if (code === 'SPECIAL_NIGHT_MENU_EMPTY') return { sentence: `Не е запазено: ${EMPTY_ON}` };
      // the backend may have saved it before the time ran out: the list shows whether it did, and what was typed stays
      if (res.timedOut) return { sentence: NOT_SURE_SAVED };
      return { sentence: `Не е запазено: ${failureReason(res.status)}` };
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      said.textContent = '';
      clearMessages(form);
      const typed = readForm();
      if (typed.toFix.length) { showFieldErrors({ fields: { ...NIGHT_FIELDS, ...menuFields() }, names: typed.toFix }); return; }
      const res = await busy({ form, work: () => save(typed) });
      if (res.status === 200 || res.status === 201) {
        said.textContent = editing ? 'Вечерта е запазена.' : 'Вечерта е добавена.';
        showInForm(null);
        loadNights();
        return;
      }
      const why = whyNotSaved(res);
      if (why.gone) {
        // deleted meanwhile (another tab, another phone): what was typed can be added anew, with a Banner chosen, its
        // groups and items as new ones
        editing = null;
        groups.forEach(group => { group.id = null; group.items.forgetIds(); });
        showFormMode();
        showBanner();
      }
      if (why.fields) showFieldErrors({ fields: { ...NIGHT_FIELDS, ...menuFields() }, names: why.fields });
      if (why.field) showFieldErrors({ fields: { [why.field]: { input: NIGHT_FIELDS[why.field].input, message: why.message } }, names: [why.field] });
      formErr.textContent = why.sentence || '';
      if (why.gone || res.timedOut) loadNights();
    });

    /* ---- switching a night on and off (#49) ---- */
    // why a night with nothing on its menu is refused, when switched on or saved while it is on: the same words both ways
    const EMPTY_ON = 'менюто на включена вечер не може да е празно. Добави ред, избери нещо от менюто на бара или покажи и редовното меню.';
    // each way a night is switched: its button, and the word for what the night is then
    const SWITCH = { on: { label: 'Включи', done: 'включена' }, off: { label: 'Изключи', done: 'изключена' } };
    // the night that is on, as the list last said (null: none)
    let nightOn = null;
    let switching = false;

    /** What to say of a switch, `way` 'on' or 'off', that the backend didn't make. */
    function whyNotSwitched({ res, night, way }) {
      if (codeOf(res) === 'SPECIAL_NIGHT_MENU_EMPTY') return `„${night.title.bg}“ не е включена: ${EMPTY_ON}`;
      if (codeOf(res) === 'SPECIAL_NIGHT_NOT_FOUND') return 'Тази вечер вече е изтрита.';
      const { done } = SWITCH[way];
      if (res.timedOut) return `Сървърът не отговори навреме и не е ясно дали е ${done}. Провери в списъка, преди да опиташ пак.`;
      return `Не е ${done}: ${failureReason(res.status)}`;
    }

    /**
     * Switch `night` `way`, 'on' or 'off', as the backend makes it. Resolves to what came of it, { switched, sentence }:
     * whether the night is now that way (one deleted meanwhile is off all the same), and what to say of it; or to null
     * while another switch is still on its way (a double click sends one). The callers then load the list again, which
     * says which night is on, the strip with it.
     */
    async function switchNight({ night, way }) {
      if (switching) return null;
      switching = true;
      const res = await callAsAdmin({ method: 'POST', path: `/admin/special-nights/${encodeURIComponent(night.id)}/${way}` });
      switching = false;
      if (res.status === 204) return { switched: true, sentence: `„${night.title.bg}“ е ${SWITCH[way].done}.` };
      const gone = codeOf(res) === 'SPECIAL_NIGHT_NOT_FOUND';
      return { switched: gone && way === 'off', sentence: whyNotSwitched({ res, night, way }) };
    }

    /**
     * With another night on, ask before `night` takes its place: true to go on. Yes swaps them in one step: the backend
     * makes the change, so the site never shows both, or neither.
     */
    async function swapAgreed(night) {
      if (!nightOn || nightOn.id === night.id) return true;
      const dialog = $('#confirm-swap');
      dialog.querySelector('[data-on]').textContent = `„${nightOn.title.bg}“`;
      dialog.querySelector('[data-next]').textContent = `„${night.title.bg}“`;
      return (await ask(dialog)) === 'swap';
    }

    /** Switch `night` `way` from its row in the list, saying under the list what came of it. */
    async function switchFromList({ night, way }) {
      if (way === 'on' && !(await swapAgreed(night))) return;
      said.textContent = '';
      const result = await switchNight({ night, way });
      if (!result) return;
      said.textContent = result.sentence;
      // the list is drawn again next, taking with it the button that had the focus: the keyboard goes on from the answer
      said.focus();
      loadNights();
    }

    // [#49 special night strip] the strip across the top of every section while a night is on (its HTML and CSS are in
    // blocks of the same name). It stays in this section's block: it shows the night the list says is on (nightOn), and
    // its «Изключи» is this section's switchNight, the list loaded again after it
    /**
     * The strip across the top of every section: shown while a night is on, naming it, with its own «Изключи»; hidden
     * while none is, and on signing out (null).
     */
    const strip = $('.ad-on');
    function showStrip(night) {
      strip.hidden = !night;
      $('#night-on-err').textContent = '';
      if (!night) return;
      strip.querySelector('[data-night-on]').textContent = `„${night.title.bg}“`;
      strip.querySelector('[data-switch-off] .vh').textContent = ` „${night.title.bg}“`;
    }

    // The strip's «Изключи», from whichever section is on screen. Once the night is off the strip goes, and the button
    // with it: the line after the strip says so, and the keyboard goes on from the section's heading
    strip.querySelector('[data-switch-off]').addEventListener('click', async () => {
      const night = nightOn;
      if (!night) return;
      $('#night-on-err').textContent = '';
      const result = await switchNight({ night, way: 'off' });
      if (!result) return;
      if (!result.switched) {
        $('#night-on-err').textContent = result.sentence;
        return;
      }
      showStrip(null);
      $('#night-on-said').textContent = `„${night.title.bg}“ е ${SWITCH.off.done}.`;
      const heading = document.querySelector('[data-section]:not([hidden]) .ad-h1');
      if (heading) { heading.tabIndex = -1; heading.focus(); }
      loadNights();
    });
    // [/#49 special night strip]

    /* ---- previewing a night (#50) ---- */
    /**
     * The menu page, in a new tab, showing `night` as guests would see it were it on, whether it is or not, under a bar
     * that says it is a preview. window.open, not a link with target="_blank", which implies noopener: only a tab opened
     * with this one as its opener gets a copy of its sessionStorage, the Session the page reads the night with. A tab
     * without it shows what guests see.
     */
    const preview = night => window.open(`../mainmenu/index.html?preview=${encodeURIComponent(night.id)}`);

    /* ---- the list ---- */
    let duplicating = false;

    /** A copy of `night`, added by the backend, its Banner a file of its own. Not twice at once: a double click adds one. */
    async function duplicate(night) {
      if (duplicating) return;
      duplicating = true;
      said.textContent = '';
      const res = await callAsAdmin({ method: 'POST', path: `/admin/special-nights/${encodeURIComponent(night.id)}/duplicate` });
      duplicating = false;
      if (res.status === 201) said.textContent = `Копието е добавено: „${res.body.title.bg}“.`;
      else if (codeOf(res) === 'SPECIAL_NIGHT_NOT_FOUND') said.textContent = 'Тази вечер вече е изтрита: няма какво да се дублира.';
      else if (res.timedOut) said.textContent = 'Сървърът не отговори навреме и не е ясно дали копието е добавено. Провери в списъка, преди да опиташ пак.';
      else said.textContent = `Не е дублирана: ${failureReason(res.status)}`;
      // the list is rebuilt next, taking with it the button that had the focus: the keyboard goes on from the answer
      said.focus();
      loadNights();
    }

    async function deleteNight(night) {
      if (!(await confirmDelete(`„${night.title.bg}“`))) return;
      const res = await callAsAdmin({ method: 'DELETE', path: `/admin/special-nights/${encodeURIComponent(night.id)}` });
      // SPECIAL_NIGHT_NOT_FOUND: it was already gone, which is what the admin wanted
      if (res.status === 204 || codeOf(res) === 'SPECIAL_NIGHT_NOT_FOUND') {
        said.textContent = 'Вечерта е изтрита.';
        if (editing && editing.id === night.id) showInForm(null);
      } else if (codeOf(res) === 'SPECIAL_NIGHT_ON') {
        // switched on meanwhile (another tab): its «Изтрий» is off once the list is drawn again
        said.textContent = 'Вечерта е включена: изключи я, преди да я изтриеш.';
      } else {
        said.textContent = `Не е изтрита: ${failureReason(res.status)}`;
      }
      said.focus();
      loadNights();
    }

    /**
     * A night's row: its Banner, small, its title in both languages (and «Включена», #49, on the one that is on), and what
     * can be done with it: switch it on or off, change, preview (#50), duplicate, delete. The one that is on can't be
     * deleted: its «Изтрий» is off, and says why.
     */
    function nightRow(night) {
      // each button says which night it acts on, for a screen reader going from button to button
      const which = ` „${night.title.bg}“`;
      const thumbnail = Object.assign(el('img', 'ad-night-banner'), {
        src: `${BACKEND}/${night.banner.path}`, alt: night.banner.alt.bg, width: night.banner.width, height: night.banner.height, decoding: 'async'
      });
      const en = el('span', 'ad-night-en', night.title.en);
      en.lang = 'en';
      const title = el('span', 'ad-night-title', el('span', '', night.title.bg), en);
      const way = night.on ? 'off' : 'on';   // the way its switch goes
      const remove = button({ label: 'Изтрий', screenReaderText: which, onClick: () => deleteNight(night) });
      const parts = [thumbnail, title, el('span', 'ad-night-acts',
        button({ label: SWITCH[way].label, screenReaderText: which, onClick: () => switchFromList({ night, way }) }),
        button({ label: 'Промени', screenReaderText: which, onClick: () => showInForm(night) }),
        button({ label: 'Преглед', screenReaderText: which, onClick: () => preview(night) }),
        button({ label: 'Дублирай', screenReaderText: which, onClick: () => duplicate(night) }),
        remove)];
      if (night.on) {
        title.append(el('span', 'ad-night-is-on', 'Включена'));
        const why = Object.assign(el('span', 'ad-hint ad-night-why', 'Включена е: изключи я, за да я изтриеш.'), { id: `sn-${night.id}-on` });
        remove.disabled = true;
        remove.setAttribute('aria-describedby', why.id);
        parts.push(why);
      }
      return el('li', '', ...parts);
    }

    /**
     * Fetch the nights and the bar's menu they pick from, and show the nights, in the backend's order. Neither shows
     * without the other: a night's menu names what it picks by the bar's menu. The strip needs the nights alone, so it
     * says which one is on whether or not the bar's menu came (#49).
     */
    async function loadNights() {
      const box = $('#night-lists');
      box.setAttribute('aria-busy', 'true');
      const [res, menuStatus] = await Promise.all([callAsAdmin({ method: 'GET', path: '/admin/special-nights' }), loadRegularMenu()]);
      box.removeAttribute('aria-busy');
      if (res.status === 200) {
        nightOn = res.body.find(night => night.on) || null;
        showStrip(nightOn);
      }
      const status = res.status === 200 ? menuStatus : res.status;
      const loaded = status === 200;
      $('#nights-load-err').textContent = loaded ? '' : `Вечерите не се заредиха: ${failureReason(status)}`;
      $('#nights-retry').hidden = loaded;
      if (!loaded) return;
      $('#night-list').replaceChildren(...res.body.map(nightRow));
      $('#night-list-none').hidden = res.body.length > 0;
      showPickers();
    }

    $('#nights-retry button').addEventListener('click', loadNights);

    // Signing out: the form back to a new night, the list, the bar's menu and the last answer gone
    function clearNights() {
      regular = NONE_LOADED();
      nightOn = null;
      showStrip(null);
      $('#night-on-said').textContent = '';
      showInForm(null);
      $('#night-list').replaceChildren();
      $('#night-list-none').hidden = true;
      said.textContent = '';
    }

    showBanner();
    showMenu(null);
    registerSection({ id: 'special-nights', load: loadNights, clear: clearNights });
  }
  // [/#47 special nights]

  /* ---------- start ---------- */
  showScreen(Boolean(session.get()));
  if (session.get()) loadSections();
  else if (!BACKEND) markInvalid({ input: $('#sign-in-password'), message: NO_ADDRESS });
})();
