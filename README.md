# Oscar Club · oscarclubsofia.com

The website of Oscar Club, a cocktail bar at 15 Slavyanska St, Sofia (since 1999). Bulgarian and English.

It replaces the old site file for file: the Bulgarian pages keep their old addresses, English is new under `/en/`,
and none of the old site's files are renamed, moved or overwritten except the two old pages.

## Two deployables

- **The site**: static, hand-written HTML, CSS and JavaScript, uploaded to the bar's current host. No build step, no
  framework. The HTML holds the design and its fixed copy (navigation, headings, the story, the catering pitch, the
  footer, labels).
- **The backend** (`backend/`): a Node + TypeScript API on MongoDB, on a host of its own. Its database is the single
  source of truth for everything at the bar that changes: the menu, the events, the opening hours and the contacts.
  The pages fetch that content from the backend's public reads as they load and render it into their markup; the
  admin panel, where the bar's staff edit it, writes it. Cocktail photos (and special nights' banners) are uploaded in
  the admin panel too, and the backend keeps them in its database and serves them. See
  [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

The content comes from the backend (see #29): the Saturday gig list, the venue settings (the opening hours and every
contact, the home page's structured data with them), the happy hour (its own read, `GET /public/happy-hour`, #65), the cocktails and the rest of the menu. The
cocktails are the signature ones, each with its photo, and the classic ones, shown on the menu as a list of their own
once the bar adds any. The rest of the menu is its Sections (#60), the shots, the sets and the spirits to start: the
menu page draws each one after the cocktails, in the bar's order, under its name, as a List (its categories open) or
an Accordion (a fold for each category), with its chips in the category bar. Without JavaScript, or when the backend
can't be had, the Sections are one "not available" note (the cocktails keep theirs), the category bar holds only the
cocktails' chip, and a link to `#shots` or `#spirits` opens the page at the top (#60 accepts this: the Sections are
all data now). And the special night that's on, if one is (#49).

### The happy hour on the site

The happy hour (#65, #68) is read from `GET /public/happy-hour`, not from the venue settings (their old `happyHour` is
not read by the site any more). Its line (the big "−50%", then the days and times, then the note when there is one)
stands in the hero slate and under the week on both home pages, and under the title on both menu pages, in the page's
language. The days follow the data, open nights only, each night's window cut to that night's opening hours: «всяка
вечер 18:00–20:00» / "every night 18:00–20:00" when every open night has the same window, else the days grouped by
identical window, Monday first, three or more in a row as a range: «ср–пт 18:00–20:00 · сб 22:00–00:00» / "Wed–Fri
18:00–20:00 · Sat 22:00–00:00". A window is read as a night's hours are: a time from 12:00 on is that evening, a time
before 12:00 is after midnight, so 23:00–01:00 is one window, and it is on at 00:30 of the next calendar day (still that
night, as the open-now line reads it). While tonight's window is on, the open-now lines say "Happy hour −40% · until
01:00", and the week hatches each night with its own window. With the happy hour switched off, or with no window on any
open night, the line, the hatch and the room the line held are gone (the line keeps its room only until the page's
data has landed, so nothing moves while it loads). On the menu page a small tag
("−40%", ivory, no pill) sits under each category's heading (the Signature and Classic cocktails', each Category's, a
Section's own heading when it holds one Category) and on an Accordion's summary, at all times while the happy hour is on,
so guests can plan; none for a category left out (0). A drink has a tag only where its percentage differs from its
category's ("−30%", or «без happy hour» / "no happy hour" for a drink left out). The percentage is the drink's own
override, else its category's, else the main one (the same rule as the backend's). While tonight's window is on and the
bar is open (Sofia time), each covered price shows the old price struck through and the new one beside it,
`price × (100 − p) / 100` rounded half up to the cent; "—" and 0 stay; it switches at the window's start and end with
no reload (the page re-reads the clock every minute). The tags and prices are drawn in the same step as the menu itself,
which waits for the happy hour (3 seconds at most). None of it is on a special night's menu page, nor on the regular
menu under it, which are drawn without it.

### The menu page during a special night

While the bar has a special night switched on in the admin panel, the menu page (`/mainmenu/`, `/en/mainmenu/`)
shows it in place of the regular menu (or, #59, above it: see below): its banner right under the header, whole; its
title (the page's one main heading, in the display face, not lit) and short text; then its menu, always in this order:
its own groups of drinks, the signature cocktails it picked (as the menu's cards), the classic ones (as the menu's
rows), the categories it picked (a heading and the rows, always open). The category bar offers a chip for each of
those parts and no other (and, #59, one for the regular menu under it). Gone for the night (unless the night shows the
regular menu, below): the regular menu, the menu's title and happy hour line, and the base-spirit filter. The header
(its open-now line too), the NX0 strip and the footer stay as they are, and so does the home page: a link from it to a
cocktail the night didn't pick (`#tarator`) opens the menu page at the top (or, #59, at that cocktail in the regular
menu under the night's).

**The regular menu under the night's (#59).** A night with «Покажи и редовното меню» ticked in the admin panel shows,
under all of the above, a heading «Редовно меню» / "Regular menu" (set as the menu's title is, but not lit, as the
night's title isn't) and then the regular menu as it is that day, drawn exactly as the menu page draws it on a
night-less day: the signature cocktails with their base-spirit filter, the classic ones, the menu's Sections. It leaves
out whatever the night picked, so a picked cocktail shows once, in the night's part, at the night's price. Its filter
acts on it alone. The category bar gets one chip for it, last. A link to a cocktail the night didn't pick (`#blue`), or
to a Section (`#shots`, `#spirits`, as the menu's structured data names them) when the night has no part by that name,
then lands there. The menu's title and happy hour line stay gone. With the switch off, the page is exactly as above.

The page asks whether a night is on as it starts, beside its other reads, and draws nothing of the menu until it
knows: the regular menu's own words (its title, the chips, the headings) wait in their places, unseen, so the regular
menu never flashes before a night and nothing moves when it shows. With no night on, the page is as it always was.
The price of that is a slow backend: the menu's body stays unseen until it answers, 10 seconds at most. When the
backend can't say (it can't be reached, it hasn't answered within 10 seconds, no address is set: then nothing is
asked), or the night can't be drawn, the page shows the regular menu, as it would have, with its notes. Without
JavaScript no night can show: the page shows the regular menu's fixed words and its "not available" notes, the
cocktails' and one for all the Sections (above); and should the script fail to load or stop half-way, those words
show after 15 seconds all the same. A picked
category takes its own anchor even when the regular menu has a Section by that name (a picked Shots category is
`#shots`), and the menu's structured data (its JSON-LD) stays the regular menu's while a night is on.

**Preview (#50).** An admin can see any night, on or off, as guests would see it while it is on: «Преглед» on its row
in the admin panel opens the menu page in a new tab at `?preview=<id>` (`/mainmenu/?preview=…`, and
`/en/mainmenu/?preview=…` from the language switch, which keeps the preview). The page reads that night with the
panel's session, which the new tab gets a copy of, and draws it exactly as above, under a line right below the header
that says «Преглед — гостите не виждат това» ("Preview — guests don't see this"); it also asks search engines not to
index it (`noindex`). Guests see nothing of it, and which night is on doesn't change. Without a session (a link
opened anywhere else, a session that has ended), for a night that has been deleted, or when the backend doesn't answer
or the night can't be drawn, `preview` is ignored and the
page shows what guests see.

`js/config.js` holds the backend's address: the live one on Northflank, committed (#53). Were it empty, the site would
survive it (below); `npm run package` refuses to build the upload unless it is an https address other than localhost.

### The admin panel

`/admin/` is where the bar's staff edit all of the content, in six sections: the events (the Saturday gig list), the
venue (opening hours, contacts), the happy hour (#67: the switch, each weekday's own times, the main percentage, a note, and a
percentage per category and per drink; a window may run past midnight, and a soft warning stands by a night the bar is
closed), the menu's categories (with their prices; at the top, the menu's Sections
they are in, #62: shots, sets and spirits to start, each with its name, description and look, List or Accordion), the
cocktails (the signature ones with their photos, and the classic ones; at the top, the base spirits the menu's filter
offers, #58) and the special nights (the bar's themed
nights, each with its banner, title, short text and menu: groups of drinks of its own, and cocktails and whole
categories picked from the regular menu, a picked cocktail perhaps at a price for the night; and, ticked or not,
«Покажи и редовното меню», the regular menu under the night's own, #59). The staff keep the
nights there and switch one on when it starts and off when it ends (#49): one at a time, switching on another asks
first and swaps them; a night with nothing on its menu (no line, nothing picked, the regular menu not shown under it)
can't be switched on, and the one that is on can't be deleted.
While one is on, a strip across the top of every section says so, with a button that switches it off.
«Преглед» on any night shows it on the menu page, in a new tab, as guests would see it (#50, above). No page links
to it, it carries `noindex`
and it isn't listed in a robots.txt (that would advertise it); only its address leads there. One shared password
signs in; the session lasts 8 hours and ends with «Изход» or when the tab is closed. «Изход» signs out the panel's
own tab only: a tab «Преглед» opened keeps its own copy of the session, signed in until it is closed or the 8 hours
are up, so close it too. When the session runs out mid-edit the panel asks for the password again and keeps what was
typed. The panel's own words are Bulgarian only; content is typed in Bulgarian and English side by side. It reads the
backend's address from `js/config.js`, like the pages. Its page, stylesheet and script are in `admin/`, apart from the
public pages' files.

### What a guest's browser asks for

The site's own files (the fonts are self-hosted too) and the content, cocktail photos and special nights' banners
included, from the site's own backend. Nothing from anyone else: no CDN, no web fonts, no analytics.

### Without JavaScript, or without the backend

All the content that comes from the backend (the events, the venue settings, the menu's categories, the cocktails and
the special night that's on, if one is) loads late, after the page, and only through the script. Without JavaScript,
when the backend can't be reached, answers with an error or hasn't answered within 10 seconds, or while no address is
set, each part of the page that shows it says the content isn't available and gives the reservation phone,
+359 899 666 633: the one data value the HTML keeps on purpose, so a guest can always reach the bar. While the content
is on its way nothing stands in for it (no spinner, no placeholder); on the menu page the regular menu's own words wait
in their places, unseen, until the page knows whether a special night is on (above, up to 10 seconds). When the
content lands, it pushes the page below it down: the gig list adds up to three rows. That is a known limit. Room kept for the rows would leave a gap, or close with the opposite jump, whenever nothing is
upcoming. The venue settings' values (the open-now line, the phone, the address …) keep their place while they load,
so nothing moves when they land, and stay empty when they can't be had. When the base spirits can't be had but the
cocktails can, the menu has no base-spirit chips: the filter and the heading's words about it ("Pick by the spirit you
drink") don't show, and every cocktail does. Chromium and Firefox keep what the guest is reading in place; Safari
doesn't. A link to a part of the page (`/#visit`) holds its place in every browser.

Nothing drawn from the backend's content works without JavaScript: the open-now line, the week of hours, the
carousel, the cocktail index and its preview, the menu's cards, rows and filter, the contacts and their copy buttons.
What a page shows without it is the fixed design copy (the headings, the story, the music section's text) and the
"not available" notes.

## Structure

```
index.html                 Home, Bulgarian   https://oscarclubsofia.com/
en/index.html              Home, English     https://oscarclubsofia.com/en/
mainmenu/index.html        Menu, Bulgarian   https://oscarclubsofia.com/mainmenu/
en/mainmenu/index.html     Menu, English     https://oscarclubsofia.com/en/mainmenu/
css/styles.css             the one stylesheet
js/config.js               the backend's address (the live one, committed; a local one is never committed)
js/main.js                 the one behaviour script, which also fetches the backend's content (documented at the top)
admin/                     the admin panel (index.html, admin.css, admin.js): unlinked, noindex
assets/fonts/              self-hosted WOFF2 subsets (Poiret One, Cormorant italic, Onest) + their OFL licences
assets/img/                photos and logos (the hero's glass as WebP; the cocktails' photos come from the backend)
assets/icons/              favicons
assets/share/              the link-preview image (1200×630)

docs/handoff.html          the hand-off note for the bar (Bulgarian, then English); not uploaded
design-system/             the v2 prototype: the design reference. Not uploaded, not edited
backend/                   the content API (Node + TypeScript), its own package on its own host; not uploaded.
                           See backend/ARCHITECTURE.md
tests/                     Playwright suite, local server, the suite's backends, old-site fixture
tools/                     packaging, the dist test run, the share-image generator
```

Links between pages are relative and always name the file (`../en/index.html`), so the pages work on the host, on a
local server and straight from disk. Canonical and hreflang URLs are absolute, in directory form (`/en/`).

Files the old site has on the server stay there and keep working: `/logoOscar.png`, `/prizeyear.png`, `/menu3.png`,
`/mainmenu/png/*`, `/mainmenu/food/*`. New files only go into new folders (`assets/`, `css/`, `js/`, `en/`, `admin/`).

### The design system

`design-system/` is the v2 prototype ("Dark room, lit glass" with the Neon Deco sign): the source of truth for how
every section looks and reads, in both languages. It draws its screens with JavaScript and loads Google Fonts, so it
is a reference only: it is never uploaded and the site doesn't use any of its files. Open it through the local server
at `http://localhost:4173/design-system/index.html` and pick Version 2, then a page, a width and BG/EN.

## Run it locally

```
npm run serve              # http://localhost:4173/index.html, this machine only (or any static server at the repo root)
```

Add `?now=YYYY-MM-DDTHH:MM` to set the clock in Sofia time, e.g. `/index.html?now=2026-11-20T01:30`.

Served from this machine, the pages ask the live backend named in `js/config.js`, which answers only pages on
oscarclubsofia.com (its CORS_ORIGINS): so the gig list, the cocktails, the menu, the hours and the contacts say they
aren't available, as they do when `js/config.js` is empty. To see them filled, run a backend here and put its address
in `js/config.js` instead (don't commit it; `npm run package` refuses it). The quickest is the one the test suite runs: the
backend on an in-memory database filled by the seed, its clock stopped at `--now`, which decides which events are
upcoming. The seed's two events are 31 October and 7 November 2026, so a moment before them lists both. It prints
its address:

```
cd backend
node --experimental-strip-types tests/support/browser-backend.ts --now 2026-10-30T20:00:00+02:00
```

For a backend on a real database, see "Running it" in `backend/ARCHITECTURE.md`; set `CORS_ALLOW_LOCALHOST=true`
there so the local pages may read it.

## Test

Dev-only tooling; none of it is uploaded. Needs Node 22.13 or newer (the suite runs the backend) and both packages'
dependencies.

```
npm install
npm install --prefix backend
npm test                   # installs Chromium for Playwright if needed, then runs tests/*.spec.js on the working tree
npm run test:all           # the same suite in all three engines: Chromium, Firefox and WebKit (Safari's engine)
npm run test:dist          # packages (below), then runs the same suite against dist/oscarclubsofia.com (Chromium)
```

`npm test` stays on Chromium so it is quick; run `npm run test:all` before a release. The few checks an engine can't
make (e.g. reading the clipboard back) are skipped there with the reason written next to the skip. The dist run takes
engines too: `npm run test:dist -- --project=chromium --project=firefox --project=webkit`. The backend's own tests run
in `backend/` (`npm test` there; see its ARCHITECTURE.md).

The pages load their content from real backends: the backend's own app on an in-memory MongoDB (never a real
database), filled by the seed, with its clock stopped at Sunday 22 November 2026, 01:30 in Sofia, a moment the pages'
`?now=` can match (`tests/backend.js`). One shared backend starts beside the static server, for the checks that only
read. A test that adds content or moves the clock gets a private backend of its own, so it never disturbs the tests
running beside it; "the backend is down" is an address nothing answers at, and "the backend hangs" a local server
that takes the request and never answers. The first run downloads a MongoDB binary (~74 MB) into
`backend/node_modules/.cache`.

The suite opens the pages in a real browser and checks only what a visitor sees and can do: the open-now status by
Sofia time, both languages side by side, every link and file resolving with nothing requested beyond the site and its
backend, the content from the backend and its unavailable state (backend down or hanging, no address, no
JavaScript), no-JS and reduced-motion behaviour, the carousel, index, filter and category bar, axe accessibility
scans, titles, link previews and JSON-LD. `tests/35-admin.spec.js` does the same for the admin panel: what an admin
sees and does, from signing in to an event showing on the home page. `tests/15-package.spec.js` checks the upload
itself (see Package).

Run one file with `npx playwright test tests/12-menu.spec.js --project=chromium` (leave out `--project` for all three
engines); pass the same arguments to the dist run with
`npm run test:dist -- tests/12-menu.spec.js`. `SITE_ROOT=<folder>` makes the test server serve another folder. The
test server answers this machine only, and never serves `backend/`, under any name the disk opens it by, so a
developer's `backend/.env` stays private.

## Package

```
npm run package
```

Deletes `dist/` and builds it again from scratch:

```
dist/oscarclubsofia.com/       the upload: exactly the files that go on the server, at their server paths
dist/oscarclubsofia.com.zip    the same files at the same paths, with no folder around them: extracted straight
                               into the site's main folder on the server
dist/README-handoff.html       the hand-off note (from docs/handoff.html), next to the folder and the zip, never in them
```

`tools/package.js` follows references instead of using a list: it starts from the four pages and the admin panel
(`admin/index.html`, named on its own because nothing links to it) and takes every file
they reference (src, href, srcset, CSS `url()`, and the absolute `https://oscarclubsofia.com/…` addresses in meta tags
and JSON-LD), then everything those files reference. An image nobody references is not shipped, and nothing from
`backend/` ever is. The fonts' OFL licences ship next to the fonts. A reference that doesn't resolve, or that points
outside the site's files, stops the build. The zip is written with Node's own zlib, so no zip tool is needed on any OS.

The package test checks that the folder holds only site files and nothing from the dev side, that every shipped file
is referenced and every reference resolves, that the zip matches the folder byte for byte with no folder around the files, and, using the stand-in
for the old site in `tests/fixtures/old-site/`, that uploading the folder over the old site leaves every old asset
URL answering with its original bytes while the four pages become the new ones.

`dist/` is git-ignored. Don't edit files there; change the source and package again.

## Hand-off

`js/config.js` holds the live backend's address, committed. The package is a copy of the working tree, so package
from a working copy that hasn't changed it: `npm run package` refuses an empty, `http://` or localhost address. The
backend's `CORS_ORIGINS` must list the site's address (it lists `https://oscarclubsofia.com` and
`https://www.oscarclubsofia.com`). The backend runs on Northflank: how it is set up is in "Deploying it" in
[backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

When a change needs both, the backend goes first. #57 (the base spirits, #58, and the regular menu on a special night,
#59) goes out in three steps: (1) push `main` (Northflank builds and starts the backend, which adds the seven base
spirits as it starts; stored nights read with the switch off); (2) check that `<backend>/public/base-spirits` answers
the seven, Водка / Vodka … Соджу / Soju, in order, and that `<backend>/public/special-night` still answers (`null`, or
the night with `"regular": null` in its `menu`), and if either fails, stop and don't upload; (3) only then package
the site and send it. The site and
admin panel as they were keep working on the new backend; the new site on the old one would show the menu with no
chips, its admin panel couldn't add or save any cocktail, and the box «Покажи и редовното меню» would do nothing. See
"Deploying #57 (base spirits, #58, and the regular menu on a Special night, #59)" in
[backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

#60 (the menu's Sections an Admin keeps) goes out the same way: (1) push `main` (the backend adds the three
Sections, Шотове / Shots, Сетове / Sets and Спиртни напитки / Spirits, as it starts); (2) check that
`<backend>/public/categories` still answers `shots`, `sets` and `spirits` and now a `sections` list of those three,
and if it doesn't, stop and don't upload; (3) only then package the site and send it. The site and admin panel as they
were keep working on the new backend (a category in a Section added meanwhile shows on neither until the new site is
up). The new site on the old backend would fail widely: the menu page would draw no Sections (one "not available"
note), and the admin panel would load no Section, so it would draw no list of categories and could add or save no
category, and its Special nights tab would list no night. The backend-first order prevents it. See "Deploying #60"
in [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

#65 (the happy hour, fully the Admin's, #66) goes out the same way: (1) push `main` (the backend stores the starting
happy hour as it starts, built from the one the venue settings were saved with: every night that window, that
percentage); (2) check that `<backend>/public/happy-hour` answers `on: true`, the seven weekdays each with the old window
and the old percentage, and that `<backend>/public/venue-settings` still answers `happyHour { from, to, discountPercent }`,
and if either fails, stop and don't upload; (3) only then package the site and send it. The site and admin panel as they
were keep working on the new backend: the old site keeps reading its one window and one percentage, worked out from the
new happy hour, and the old panel can still save the hours and contacts. **Until the upload, an edit in the old panel's
happy hour fields does nothing:** the happy hour is set in its own «Happy hour» tab, which the hand-off note says. See
"Deploying #65" in [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

Whoever hosts the backend: the cocktail photos and the special nights' banners are kept in its MongoDB database
(the `photos` collection), so backing up the database backs them up too, and the backend needs no disk of its own.
A backend that kept them in a `PHOTOS_DIR` folder before #51 moves them over once with
`npm run migrate-photos -- --from <that folder>`. See "Photos" in [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

Send `dist/oscarclubsofia.com.zip` and `dist/README-handoff.html` beside it to the bar. The note (source:
`docs/handoff.html`) says, in Bulgarian and English: what to upload (the zip's contents into the site's main folder,
overwriting), that `js/config.js` already holds the backend's address and must not be changed, what must not be deleted on the server, three
checks after the upload, the admin panel's address and its six sections, where the cocktail photos and the special
nights' banners are kept (in the backend's database, backed up with it), the open items (NX0 partnership terms,
founder's name, rating snapshot), and what the bar types in the panel itself (the hours, the happy hour in its own
«Happy hour» tab, Averna's euro price, the classic cocktails).

## Content still to confirm with the bar

Left off the site until the bar confirms them, never guessed (no "Питай бара" / "Ask the bar" markers on the pages):

- the NX0 partnership terms (the download link, https://nx0.ai/en/downloads, is on both menu pages);
- the founder's name: hidden from the story until the owner confirms it;
- the Google and Tripadvisor ratings are a November 2026 snapshot.

Which drinks are left out of the happy hour is no longer an open question: the owner sets it himself, in the «Happy hour»
tab (#65): a percentage per category and per drink, 0 for left out.

The bar types these in the admin panel itself, so they wait for no one:

- the opening hours (Заведение) and the happy hour (its own «Happy hour» tab, #65: a switch, each weekday's times, past
  midnight too, a main percentage, a note, and a percentage per category and per drink, 0 for left out). The seed loads
  November 2026's hours: every night from 18:00 to 23:30, to 02:00 on Thursdays and to 03:00 on Fridays and Saturdays,
  and the backend starts with a happy hour of 50% off, 18:00–20:00, every night. The happy hour
  shows in the hero slate and under the week on both home pages, under the title on both menu pages, and in every
  open-now line while it is on;
- Averna's price in euro (the old site lists it in leva) (Категории). The seed leaves it without a price, so both
  menu pages show a dash "—" there until the bar types it;
- the classic cocktails (Коктейли). The seed loads none; once the bar adds one, both menu pages show them in a list
  of their own, after the signature cocktails.
