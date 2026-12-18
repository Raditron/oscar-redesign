# Backend architecture

The backend is the single source of truth for everything on the site that changes: the menu, the events, the bar's
hours and its contacts. It is a Node + TypeScript + Express application on MongoDB, deployed on its own host,
separately from the static site. The site fetches from it; the admin panel writes to it.

It is also a practice project in domain-driven design, so its structure is deliberate. This file explains that
structure: the four layers, the one rule between them, and where each kind of code goes. Then it walks through
Events, the first aggregate built through every layer, as the worked example to copy. The words it uses for the
bar's things (ServiceNight, Money, Event, …) are defined in [GLOSSARY.md](GLOSSARY.md).

## Running it

Needs Node 22, 22.13 or newer (`engines` in `package.json`; the host installs the newest 22.x). Everything happens in
this folder. The site's browser suite at the repo root runs this
backend too (`tests/support/browser-backend.ts`), so it needs these dependencies installed; the site package
(`npm run package` at the root) ships nothing from here.

```
npm ci
npm test               # every test, on an in-memory MongoDB (the first run downloads a mongod binary, once)
npm run typecheck      # tsc over src/ and tests/, no output
npm run build          # src/ → dist/
npm start              # runs dist/main.js, reading .env when there is one
npm run hash-password  # asks for the admin password (hidden) and prints its hash for ADMIN_PASSWORD_HASH
npm run seed -- --backend http://localhost:3000
                       # asks for the admin password and fills the running backend's empty database
                       # with the site's current content (--force: into one that has some, adding
                       # only what is missing)
npm run migrate-photos -- --from ./photos
                       # once, after #51: copies the photos of the folder PHOTOS_DIR used to name into
                       # the database (see "Photos" below)
```

The backend's own configuration, the env config, comes from environment variables, described one by one in
[.env.example](.env.example). For a local run, copy it to `.env` (git ignores it) and fill it in. The backend checks
every variable at startup and refuses to start, naming each one that is missing or malformed. It needs no folder of
its own: everything it keeps, the photos included, is in the database (see "Photos" below). ("Settings" on its own
is never used for this: it would be mistaken for VenueSettings, the bar's details that the admin panel edits.)

## Deploying it: Northflank (#53)

The backend runs on [Northflank](https://northflank.com) as one always-on service. Northflank builds it from this
folder with a buildpack: there is no Dockerfile. Every push to `main` builds it and deploys it again. The site is not
part of this: it stays on the bar's own host, and only `js/config.js` there holds this service's address.

Two files in this folder are for the host:

- **`Procfile`**: `web: node --enable-source-maps dist/main.js`, the command the service runs. It is `node` itself,
  not `npm start`, so the host's stop signal reaches the backend, which then finishes the requests in flight and
  closes the database connection (`main.ts`). It also skips `.env`, which the host never has.
- **`package.json`**: `engines` pins Node 22, which the tests run on. Without the pin, the buildpack would install the
  newest Node there is.

The buildpack installs the dependencies from `package-lock.json` (sharp's Linux build among them), runs
`npm run build` (`src/` → `dist/`), then starts the `Procfile`'s command.

### Setting it up, once

1. **Let Northflank into MongoDB Atlas.** A Northflank service connects from shared addresses that change, so in
   Atlas, under Network Access, allow access from anywhere (`0.0.0.0/0`). The database's own user and password
   still guard it. To allow one address only, Northflank sells a fixed one ("Dedicated egress IP"): list that
   instead.
2. **A secret group** in the Northflank project, holding the runtime variables (each is described in
   [.env.example](.env.example)):

   | Variable | Value |
   |---|---|
   | `PORT` | `8080`, the port in step 3 |
   | `MONGODB_URI` | the Atlas connection string, naming the database. Local runs use the same database, so whatever is changed while testing locally changes the live site. |
   | `JWT_SECRET` | a new one, not the local one: `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` |
   | `ADMIN_PASSWORD_HASH` | the hash, pasted as it is, without the quotes `.env` needs around it |
   | `CORS_ORIGINS` | `https://oscarclubsofia.com`, and also `https://www.oscarclubsofia.com` if the site answers there too, separated by a comma |
   | `CORS_ALLOW_LOCALHOST` | `false` |
   | `TRUST_PROXY_HOPS` | `1`: Northflank's load balancer is the one proxy in front, and it adds each visitor's own address to the end of `X-Forwarded-For` (see "Admin access" below) |

3. **A combined service** (it builds and deploys in one):
   - Repository `Raditron/oscar-redesign`, branch `main`, with building and deploying on every push switched on.
   - Build type **Buildpack**, with the default Heroku builder (if it fails there, `heroku/builder:24`). Build
     context **`/backend`**.
   - Build argument `MONGOMS_DISABLE_POSTINSTALL=1`. It stops mongodb-memory-server, a test-only package, from
     downloading a MongoDB server for the tests on every build. It is not a secret.
   - One port: `8080`, HTTP, public. Northflank gives it an https address.
   - Health checks: **readiness**, HTTP `GET /health` on port 8080. **Liveness**, TCP on port 8080. `/health` asks
     the database too: as a liveness check, a short Atlas outage would restart a backend that is fine.
   - One instance. Failed logins are counted in memory, so each copy would keep its own count (see "Admin access"
     below). At least 512 MB of memory: sharp resizes uploads of up to 10 MB in memory.
4. **Check it.** The build log says `Mongodb-Memory-Server* postinstall skipped`. The service's log says
   `Oscar backend listening on port 8080`. `<address>/health` answers 200 `{"status":"ok",…}`, and a photo
   (`<address>/photos/<file>`, from `GET <address>/public/cocktails`) answers 200 `image/webp`.
5. **Point the site at it.** Put the address in `js/config.js` (no trailing slash), then package the site and send it
   to the bar (the repo's README, "Hand-off").

The admin password is the hash in the secret group. To change it, make a new hash (`npm run hash-password`), put it in
the secret group, and restart the service: that also signs every admin out.

### Deploying #57 (base spirits, #58, and the regular menu on a Special night, #59): the backend first

The menu's chips come from `GET /public/base-spirits` (#58). A night's switch «Покажи и редовното меню»
(`showsRegularMenu`) and the regular menu under it (`menu.regular` in the guest JSON, #59) come from the backend too.
A backend from before #57 has none of them, so #57 goes out in this order:

1. **Push `main`.** Northflank builds and starts the backend. As it starts, it adds the seven base spirits to the
   database, which has none yet, under the ids its cocktails already name ("Base spirits: the API" below). Stored
   nights have no `showsRegularMenu` and read as switch off ("Special nights: the API" below). Nothing else is
   migrated.
2. **Check it.** `GET <address>/public/base-spirits` answers the seven, Водка / Vodka … Соджу / Soju, in the menu's
   order, and `GET <address>/public/special-night` still answers: `null` while no night is on, or the night with
   `"regular": null` in its `menu`. If either fails, stop: don't upload the site.
3. **Then package the site and upload it by FTP** (the repo's README, "Hand-off").

Why in that order: the site and admin panel as they were work on the new backend. The old menu page keeps its own
chips and never reads `regular`; the old panel's base ids are the seven the backend adds; and the old panel never
sends `showsRegularMenu`, which a save (`PUT`) without it keeps as it is, so a panel left open in a tab can't untick
the switch. The other way round fails: the new site on the old backend would show the menu with no chips, its admin
panel couldn't add or save any cocktail («Основа» reads `GET /admin/base-spirits`, which the old backend answers 404,
so it offers no base), and the switch box would do nothing (ticked and saved, it is gone on the next load). Any later
change that needs a new backend read goes out the same way.

### Deploying #60 (Sections an Admin keeps, #61): the backend first

The menu's Sections come from the backend (#61): `GET /public/categories` gains `sections`, and the admin panel keeps
them under `/admin/sections`. The new menu page (#63) and admin panel (#62) read them; a backend from before #61 has
none. So #60 goes out in this order, as #57 did:

1. **Push `main`.** Northflank builds and starts the backend. As it starts, it adds the three Sections the bar starts
   with to the database, which has none yet (`shots`, `sets`, `spirits`, the ids its Categories already name:
   "Sections: the API" below). Nothing else is migrated.
2. **Check it.** `GET <address>/public/categories` answers `shots`, `sets` and `spirits` as before, and a `sections`
   list of three: Шотове / Shots, Сетове / Sets, Спиртни напитки / Spirits, each with its categories. If it doesn't,
   stop: don't upload the site.
3. **Then package the site and upload it by FTP** (the repo's README, "Hand-off").

Why in that order: the site and admin panel as they were work on the new backend. The old menu page reads only
`shots`, `sets` and `spirits`, which keep their shape (the Categories of the Section with that id; empty once it is
gone), and never reads `sections`; the night's `menu.regular.categories` is written by the same code. The old admin
panel sends a Category's `section` as one of the three ids, which the backend has; a wrong one is still 400 on
`section`. The other way round fails, and widely, since `/admin/sections` answers 404 there:

- the new menu page has no `sections` to draw: its Sections' box says they aren't available, and a Special night that
  shows the regular menu is drawn as the regular menu alone;
- the new admin panel loads no Section, so it draws no list of categories, and its «Раздел» offers none: no category
  can be added or saved;
- its Special nights tab can't load the bar's menu it picks from, so it lists no night and says they didn't load.

The backend-first order prevents all of it: the new site only ever meets a backend that has Sections. While the old
site is up, a Category in a Section an Admin added shows in no part of the old menu page, and the old panel doesn't
list it. Once the new site is up, #64 drops the old keys.

### Deploying #65 (the happy hour, fully the Admin's, #66): the backend first

The happy hour is its own aggregate (#66): `GET /public/happy-hour` and `GET`, `PUT /admin/happy-hour` are new, and the
VenueSettings no longer hold it. The new admin panel (its «Happy hour» tab, #67) and the new site (#68) read them; a
backend from before #66 has none. So #65 goes out in this order, as #57 and #60 did:

1. **Push `main`.** Northflank builds and starts the backend. As it starts, it stores the starting happy hour in the
   database, which has none yet, built from the happy hour the stored venue settings were saved with: on, every weekday
   that window, that percentage, no note, no overrides ("Happy hour: the API" below). The venue settings document keeps
   its old `happyHour` as it is. Nothing else is migrated.
2. **Check it.** `GET <address>/public/happy-hour` answers `on: true`, the seven weekdays each with the old window
   (18:00–20:00, unless it was changed), `discountPercent` (50, unless it was changed), `note: null` and no overrides; and
   `GET <address>/public/venue-settings` still answers `happyHour { from, to, discountPercent }` as before. If either
   fails, stop: don't upload the site.
3. **Then package the site and upload it by FTP** (the repo's README, "Hand-off").

Why in that order: the site and admin panel as they were work on the new backend. The old site reads
`happyHour { from, to, discountPercent }` from `/public/venue-settings`, which keeps it, worked out from the new happy hour
(the first weekday that has a window, and the main percentage; while it is off or has no window, the last values the
venue settings were saved with); the old admin panel still PUTs the venue settings with a `happyHour`, which the backend
accepts and ignores. The other way round fails: the new site and panel on the old backend would find no `/public/happy-hour`
(404), so the site would show no happy hour and the panel's tab could neither load nor save.

**What the old site shows in between** (until the FTP upload): the happy hour as before, one window every evening, from
the first weekday with a window. The owner can already set the new happy hour (if the new panel is up), but the old site
draws only that one window and the main percentage, never the days, the per-day times, the note, a left-out category or a
percentage per drink, and it ignores the switch (while it is off, the old site keeps showing the last window). **An edit in
the old panel's happy hour fields does nothing** (the backend ignores it): the hand-off note says to use the new tab.
The new site draws all of it. A follow-up, after the upload (like #64), drops `happyHour` from the venue settings' answers
and body, and the old `happyHour` from the stored document.

## The layers

```
        interface ─────────┐
       (HTTP: Express)     ▼
                       application ──────▶ domain
                           ▲
     infrastructure ───────┘
   (MongoDB, clocks)

   main.ts · composition-root.ts · config.ts: the outer shell, which knows all four and wires them together
   scripts/: tools run by hand · seed/: the seed one of them starts, a client of the admin API
   (both outside the layers too)
```

**Dependencies point inward only.** Code may import from its own layer and from the layers it points at, never
outward. The domain is the centre: it imports nothing but other domain code and the JavaScript standard library,
so it never sees Express, MongoDB or zod. That keeps the bar's rules in plain classes that can be read and tested
without a server or a database, and lets the outer layers change (another database, another web framework) without
touching them. `tests/architecture/dependencies.test.ts` reads every import in the four layers' folders (and in
`seed/`) and holds each layer to the "May import" column below, its layers and its packages alike, since a wrong
import would otherwise compile and run without anyone noticing. What a test of imports can't see is a global; the
domain uses two, both part of every JavaScript runtime rather than of Node or a library: `Intl`, to read an instant on
Sofia's clock and to order the Special nights by their Bulgarian titles, and `crypto.randomUUID()`, to give a new
Event, Category, MenuItem, Cocktail, Base spirit, Section, Special night or Own group its id.

| Layer              | What it holds                                                                                                                                                                                           | May import                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **domain**         | Entities, value objects and aggregates; the rules they enforce; the errors they raise; the repository interfaces for each aggregate; facts about the bar that every rule shares, such as its time zone. | domain                                                                             |
| **application**    | One service per aggregate, with a method per use case, and the errors it raises; the rules of admin access (`application/auth/`). The ports those services need from the outside world (the Clock, …).  | domain, application                                                                |
| **infrastructure** | Adapters that implement those ports and repository interfaces: MongoDB repositories and their document mappers, the clocks, the password check (bcrypt), the session tokens (JWT) and the photo store (sharp, MongoDB's `photos` collection). | domain, application, the libraries it adapts (MongoDB, bcrypt, JWT, sharp, Node's crypto) |
| **interface**      | HTTP: routers and their handlers (the controllers), zod schemas for request bodies, the photo upload (multer), serving the photos, CORS, the admin guard, turning errors into responses, and the Logger the error handler reports to. | domain, application, Express, zod, multer                                          |
| **outer shell**    | `config.ts` (the env config), `composition-root.ts` (wiring), `main.ts` (the process), `scripts/` (tools run by hand), `migrations/` (one-off moves of data, run by a script), `seed/` (the seed, a client of the admin API). | everything, except `seed/`, which imports only its own files (and `node:fs/promises`, to read the photos it uploads) |

Interface and infrastructure never import each other: they only meet in the composition root.

A few consequences, each a choice the code makes on purpose:

- **Validation happens twice.** zod checks request bodies at the HTTP edge, so a client gets every problem, field by
  field, in one 400. The domain checks its invariants again in its own constructors (a Money is never negative,
  wherever it came from), because the domain never trusts that someone else checked.
- **Application services depend only on interfaces, never on an adapter.** A repository interface describes a
  collection of aggregates, which is a domain idea, so it lives in the domain next to its aggregate. Every other
  port (the Clock, the ScheduleProvider, the DatabaseProbe, …) is something the domain has no word for, so it lives
  in `application/ports/`, one folder for all of them, and the domain stays free of it. Infrastructure implements
  both kinds. The `Logger` is not a port: no use case logs, so it is declared in `interface/http/`, beside the error
  handler that uses it. (The one adapter that logs, `MongoPhotoStore`, for a photo file it couldn't remove, takes the
  same object under a shape it declares itself, since infrastructure never imports the interface layer.)
- **The domain never asks for the time.** Application services read the Clock and pass the moment in, so a domain
  rule such as "is this Event upcoming?" is a plain function of its arguments.
- **No Mongoose.** Its models mix persistence into the domain objects. The native driver keeps documents in
  infrastructure, and a mapper per aggregate translates between a document and a domain object.

## Where things go

| You're writing …                                                               | It goes in                                                          |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| a value object or fact several aggregates share (Money, Photo, …)              | `src/domain/shared/`                                                |
| an aggregate, its entities, its rules and its repository interface             | `src/domain/<aggregate>/`, e.g. `src/domain/events/`                |
| a use case                                                                     | a method of the aggregate's service, `src/application/<aggregate>/` |
| a step several services' use cases share (keeping a photo's file)              | `src/application/<what it is>/`, like `application/photos/`         |
| an error a use case raises that isn't a domain rule (an unknown id)            | beside the service, `src/application/<aggregate>/`                  |
| a port a use case needs (other than a repository interface)                    | `src/application/ports/`                                            |
| an error a port's adapters raise, as part of what the port promises            | the port's file, like `UnsupportedPhotoError` in `photo-store.ts`   |
| a MongoDB repository and its document mapper                                   | `src/infrastructure/mongo/`                                         |
| a part several documents hold, and its mapper (a Photo, a MenuItem)            | `src/infrastructure/mongo/<what it is>-document.ts`, like `photo-document.ts` |
| any other adapter for a port                                                   | `src/infrastructure/<what it adapts>/`, like `clock/` or `auth/`    |
| routes, their handlers, their zod request schemas and their JSON answers       | `src/interface/http/<resource>/`, like `interface/http/events/`     |
| what several resources' routes share (a photo's upload, body and JSON; a MenuItem's body and JSON) | `src/interface/http/<what it is>/`, like `interface/http/photos/`, `menu-items/` |
| a new error code, or the HTTP answer for a domain or application error         | `src/interface/http/errors/`                                        |
| a new environment variable                                                     | `src/config.ts`, and a described entry in `.env.example`            |
| wiring a new object                                                            | `src/composition-root.ts`                                           |
| the site's content of one kind for the seed                                    | a step in `src/seed/steps/`, listed in `src/seed/seed.ts`           |
| a tool run by hand                                                             | `src/scripts/`, started by an npm script in `package.json`          |

The folders today:

```
src/
  main.ts                      the process: the real env config, real database (prepared first), system clock, listen
  composition-root.ts          composeApp(): builds every object, by hand; prepareDatabase(): what the database needs
                               before a backend serves it (the starting Base spirits, #58, Sections, #60, and HappyHour, #65)
  config.ts                    environment variables → a checked Config
  domain/
    shared/bar-time-zone.ts    BAR_TIME_ZONE: the bar keeps Sofia time
    shared/domain-error.ts     DomainError: what every refusal of a domain rule extends
    shared/money.ts            Money: whole euro cents, never negative
    shared/localized-text.ts   LocalizedText: Bulgarian and English, neither blank
    shared/calendar-date.ts    a day with no time or zone (an Event's date), and the Weekday
    shared/time-of-day.ts      HH:MM on the bar's wall clock (opening and closing times)
    shared/weekly-schedule.ts  DayHours and WeeklySchedule: the bar's hours
    shared/service-night.ts    ServiceNight: which of the bar's nights a moment belongs to
    events/event.ts            the Event aggregate
    events/event-lists.ts      which Events guests see, and the order Events are listed in
    events/event-repository.ts EventRepository: the interface to every Event
    shared/slug.ts            Slug: lower-case letters, digits and single hyphens, as the menu's anchors are written
    shared/position.ts        Position: a whole number from 1, the bar's chosen order
    shared/by-id.ts           byId(): the order that settles what a list leaves equal (the same on every load), for
                              Categories and Cocktails; event-lists.ts keeps its own copy, since Events stay as they were
    shared/list-order.ts      inListOrder(): a list the Admin keeps in order (the Base spirits, the Sections), by
                              position, then by id
    shared/duplicate-slug-error.ts   DuplicateSlugError, and the rule "no two share a slug"
    shared/repeated-id-error.ts      RepeatedIdError, and the rule "each id once in its list" (refuseRepeatedIds), which a
                              Category's MenuItems, a Special night's Own groups and theirs are held to, each with an
                              error of its own (DuplicateMenuItemError, DuplicateOwnGroupError)
    shared/photo.ts           Photo: a kept file's name, its size and its alt text (a Cocktail's photo, a Special
                              night's Banner), and isPhotoFileName(), the rule for that name
    venue-settings/           VenueSettings (the one there is), Contacts, the value objects they hold (PhoneNumber,
                              EmailAddress, InstagramHandle, WebLink) and its repository interface
    happy-hour/               HappyHour (the one there is, #65), HappyHourWindow, HappyHourNote, OneWindowHappyHour (the
                              old happy hour, which the starting one is built from), its repository interface
    categories/               Category with its MenuItems inside, category-lists.ts (the admin list's order, and the
                              Categories in their Sections, #60), its repository interface
    cocktails/                Cocktail (Signature or Classic), its parts (Volume, AccentColour), cocktail-lists.ts,
                              its repository interface
    base-spirits/             BaseSpirit (#58: the list the Admin keeps, which a Cocktail's base spirit is one of),
                              starting-list.ts (the seven every backend starts with), cocktail-base-rules.ts (the rules
                              between it and the Cocktails: a Cocktail is on one of the list; one a Cocktail is on isn't
                              deleted), its repository interface; the list's order is shared/list-order.ts
    sections/                 Section (#60: a part of the menu, from the list the Admin keeps, which a Category is in),
                              its parts (SectionSlug: a Slug that isn't one of the menu page's own ids, which
                              reserved-page-ids.ts lists; SectionDescription: a LocalizedText of at most 300 characters
                              in each language; look.ts: List or Accordion), starting-list.ts (the three every backend
                              starts with), category-section-rules.ts (the rules between it and the Categories: a
                              Category is in one of the list; one that holds a Category isn't deleted), its repository
                              interface; the list's order is shared/list-order.ts
    special-nights/           SpecialNight with its Banner (#47), special-night-menu.ts (its menu, #48: the
                              SpecialNightMenu, its Own groups and Picks, PickRef (which Cocktail or Category a Pick is
                              of: its kind and id), and their rules), guest-menu.ts (the Guest menu: the menu as guests
                              see it, given the regular menu, and #59 the regular menu under it), special-night-lists.ts
                              (the admin list's order), special-night-on.ts (what may be On, #49: a night with a line
                              on its menu or, #59, the regular menu shown under it, and not deleted while it is), its
                              repository interface (the nights, and the On pointer)
  application/
    ports/clock.ts             Clock: where "now" comes from
    ports/schedule-provider.ts ScheduleProvider: the bar's WeeklySchedule
    ports/database-probe.ts    DatabaseProbe: "can the database answer?"
    ports/admin-password.ts    AdminPassword: "is this the admin password?", and a fingerprint of it
    ports/session-tokens.ts    SessionTokens: a session's expiry and password fingerprint, into a signed token and back
    ports/photo-store.ts       PhotoStore: an upload kept as a photo file, a kept file copied, a file discarded, and a
                               file found to serve it; the UnsupportedPhotoError it refuses an upload with
    photos/photo-files.ts      PhotoUpload, and PhotoFiles: the order a photo's file and its document are saved in (keep
                               the file, save, discard the old one), which the Cocktails' and the Special nights'
                               services share, each with its own PhotoStore
    events/event-service.ts    the use cases for Events
    events/event-errors.ts     what they refuse: an unknown id
    venue-settings/, categories/, cocktails/, base-spirits/, sections/, special-nights/
                               each: its service (the use cases) and its errors (an unknown id, no VenueSettings saved yet)
    happy-hour/happy-hour-service.ts   the use cases for the HappyHour: read, replace, less what the menu no longer has
    happy-hour/starting-happy-hour.ts  addStartingHappyHour: the starting one stored when none is kept (#65)
    base-spirits/starting-base-spirits.ts  addStartingBaseSpirits: the starting list added to a database that has none
                               (#58), as a backend starts
    sections/starting-sections.ts  addStartingSections: the same for the three starting Sections (#60)
    special-nights/drop-picks.ts  dropFromEveryNight: a deleted Cocktail or Category taken off every night that picked
                               it, which the Cocktails' and the Categories' deletes share (#48); every night is tried
                               even when one can't be saved, and a delete of something gone already runs it too
    health/health-service.ts   the use case: "can the backend serve requests?"
    auth/admin-auth-service.ts the use cases: log in, check a session
    auth/failed-login-limit.ts the rule: 5 failed logins per address per 15 minutes
    auth/auth-errors.ts        what admin access refuses, and why
  infrastructure/
    clock/system-clock.ts      production: the machine's clock
    clock/fixed-clock.ts       tests: a clock that stands still until a test moves it on
    schedule/venue-settings-schedule-provider.ts   ScheduleProvider, answered with the hours an Admin keeps in VenueSettings
    mongo/mongo-event-repository.ts             EventRepository on MongoDB's `events` collection
    mongo/event-document.ts                     an Event's document, and the mapper both ways
    mongo/mongo-venue-settings-repository.ts, mongo-category-repository.ts, mongo-cocktail-repository.ts,
    mongo/mongo-base-spirit-repository.ts, mongo-section-repository.ts, mongo-special-night-repository.ts,
    mongo/mongo-happy-hour-repository.ts
                                                the other seven repositories, each with its document mapper
                                                (venue-settings-document.ts, category-document.ts, cocktail-document.ts,
                                                base-spirit-document.ts, section-document.ts, happy-hour-document.ts,
                                                special-night-document.ts); the Special nights' keeps the On pointer
                                                (#49) too, the one document of `specialNightOn`; the Base spirits' (#58,
                                                `baseSpirits`) and the Sections' (#60, `sections`) add one only when its
                                                id isn't there (addIfAbsent), for backends starting at once, as the HappyHour's (#65, `happyHour`, one
                                                document) does; the VenueSettings' save sets its fields and leaves a
                                                `happyHour` stored before #65
    mongo/duplicate-key.ts                      DUPLICATE_KEY: MongoDB's code for a key that is taken, which those two
                                                and the photo move (migrations/) ask
    mongo/photo-document.ts                     a Photo inside a document, and the mapper both ways (a Cocktail's, a
                                                Special night's)
    mongo/mongo-photo-store.ts                  PhotoStore on MongoDB's `photos` collection, each store at most as wide
                                                as it is made for
    mongo/photo-file-document.ts                a photo's file as the `photos` collection keeps it: named by its file,
                                                its bytes whole
    mongo/menu-item-document.ts                 a MenuItem inside a document, and the mapper both ways (a Category's, a
                                                Special night's Own group's)
    mongo/restoring.ts                          the way back from a document: a broken rule is an unexpected error
                                                (the four mappers above; event-document.ts does the same in its own
                                                try/catch, since Events stay as they were)
    mongo/mongo-database-probe.ts               DatabaseProbe, answered by MongoDB's ping
    auth/bcrypt-admin-password.ts               AdminPassword, checked against the bcrypt hash in the env config
    auth/jwt-session-tokens.ts                  SessionTokens as JSON Web Tokens signed with JWT_SECRET
    photos/ready-for-the-site.ts                sharp's part: an upload judged by its bytes and made a WebP file for the
                                                site; contentTypeOf(), for the migration
  interface/http/
    http-app.ts                the Express app: the order every request passes through
    cors.ts                    CORS for the configured origins only
    validation.ts              parseBody(): a request body checked by its zod schema, or a 400 with details
    logger.ts                  Logger: where unexpected errors are reported
    errors/http-error.ts       the error format: codes, body, HttpError
    errors/to-http-error.ts    the one place an expected error gets its status and code
    errors/error-handler.ts    404 for unknown routes; the one place errors become responses
    health/health-router.ts    GET /health
    auth/login-router.ts       POST /auth/login
    auth/require-admin.ts      the guard in front of /admin
    events/events-router.ts    GET /public/events; GET, POST, PUT, DELETE /admin/events
    events/event-body.ts       the request body for an Event: zod schema → EventDetails
    events/event-json.ts       the answers: an Event as guests and as the admin panel get it
    body-fields.ts             what request bodies are built from, viaDomain(): a domain refusal as a field's problem,
                               and eachIdOnce(): a list's id given twice, refused by the domain's rule, on that id
    venue-settings/, categories/, cocktails/, base-spirits/, sections/, special-nights/, happy-hour/
                               each: its body (zod → domain values), its JSON answers and its router
    photos/photo-upload.ts     readPhotoUpload(), readDetailsUpload(): the form uploads with a photo, read by multer;
                               readJsonOrUpload(): a body that comes as JSON or, with a photo, as a form upload
    photos/photo-body.ts       the photo's request bodies: the upload's fields, and new alt text
    photos/photo-json.ts       PhotoJson: a photo as the site and the admin panel put it in an <img>
    photos/photos-router.ts    GET /photos/<file>: the photo files, read from the PhotoStore, for guests
    menu-items/menu-item-body.ts   menuItems: a list of MenuItems in a request body (a Category's, an Own group's)
    menu-items/menu-item-json.ts   a MenuItem as guests and as the admin panel get it (publicMenuItemJson,
                               adminMenuItemJson), a Category's and an Own group's alike
  seed/
    seed.ts                    seed(): the steps in order, and the refusal of a database that has content
    seed-step.ts               SeedStep: one kind of content
    collection-step.ts         a step for a kind there are many of, given what "the same" means for it (and how one is
                               added, when it takes more than a POST)
    admin-api.ts               the admin API as the seed calls it, over HTTP
    steps/events.ts            the two Events the site used to list
    steps/venue-settings.ts, steps/categories.ts, steps/cocktails.ts
                               the rest of the site's content: the VenueSettings (hours and contacts; the happy hour is the
                               starting one every backend stores, #65), the menu's Categories, the cocktails
    photos/                    the 13 cocktails' photos, which the cocktails step uploads
  scripts/
    hash-password.ts           npm run hash-password: the admin password → its bcrypt hash
    seed.ts                    npm run seed: the seed, from the command line
    read-password.ts           how both take the password: from standard input, hidden at a terminal
    migrate-photos.ts          npm run migrate-photos: the photo migration, from the command line
  migrations/
    photos-from-folder.ts      migratePhotos(): a photos folder (the old PHOTOS_DIR) into the `photos` collection, and
                               a check of what the database points at (#51)
tests/
  domain/                      the domain layer: value objects and aggregates, no HTTP, no database
  contract/                    the HTTP API of the composed app (Supertest)
  config/                      the environment, and starting the process
  scripts/                     the scripts, run as processes
  migrations/                  the photo migration, on a composed backend's database; the starting Base spirits a
                               database from before #58 gets as a backend starts on it, and the starting Sections one
                               from before #60 gets, and the starting HappyHour one from before #65 gets, built from its
                               venue settings
  seed/                        the seed, called as a program calls it
  architecture/                the imports between the layers
  support/                     the test harness
```

## The worked example: Events, layer by layer

Events is the reference slice: the first aggregate built end to end, and the pattern VenueSettings, Categories and
Cocktails then followed. An Admin adds, edits and deletes Events; guests see the next three upcoming ones. This section
goes from the centre outwards, one layer at a time, with the reason for each choice.

### 1. Domain: the bar's rules, in plain classes

**Value objects** (`src/domain/shared/`) each hold one value and the rules that make it valid: Money (whole euro
cents, never negative), LocalizedText (Bulgarian and English, neither blank), a calendar date, a time of day, a
weekday's DayHours, the WeeklySchedule.

- *Why a value object rather than a primitive.* A `number` can be −3, 14.999 or NaN; a `string` title can be blank.
  Every function that took one would have to check it again. A `Money` can only be made by `Money.ofCents`, which
  refuses those, so whoever holds a Money knows it is valid without looking.
- *How each is built.* A private constructor and a static factory (`Money.ofCents`, `LocalizedText.of`,
  `CalendarDate.parse`) that checks before it creates, so no instance skips the check. Fields are `readonly`: a
  value never changes, you make another. What it refuses, it throws as its own subclass of `DomainError`
  (`InvalidMoneyError`, `BlankTextError`, …), with a message written for people, so a test can name the exact rule.
- *What a factory checks, and what it trusts.* It checks what a type can't say: a blank string, a negative number,
  a day that opens and closes at the same time. What a type already says (a week has all seven days, an Event's
  details are value objects) the compiler holds every caller to, so it isn't checked a second time at runtime.
- *A state the type can't get wrong.* A DayHours is closed, or it has both times: its `times` is one value, null on a
  closed day, rather than two times that could each be missing, one without the other.
- *Why a calendar date and a time of day of our own.* A JavaScript `Date` is an instant, and the same instant falls
  on different days in different time zones: "31 October" kept as a Date at midnight can turn into the 30th when
  something reads it in UTC. An Event's date is a day in Sofia, so it is kept as a day, with no zone to be read in.

**ServiceNight** (`shared/service-night.ts`) is the rule that needs the time: `ServiceNight.at(instant, schedule)`
reads the instant on Sofia's clock and names the ServiceNight it belongs to. A moment after midnight and before the
previous day's closing time (when that day closes after midnight) belongs to the previous day's ServiceNight:
Sunday 01:30 is still Saturday's, but Monday 00:10 is Monday's, since Sunday closed at 23:30. A closed day carries
nothing past midnight, and neither does a day that closes at exactly 00:00. Both inputs are arguments, so the rule
never reads a clock or a database, and the same arguments always give the same ServiceNight: a test can try any
moment without waiting for it.

**The Event aggregate** (`events/event.ts`):

- *An entity, not a value object.* Two Events with the same date and title are still two Events, and an Event stays
  the same Event when an Admin edits it. Its `id` says which one it is.
- *Its own aggregate.* Nothing else has to change when an Event changes, and nothing inside it has an identity of its
  own (its date, title and entry fee are value objects). So it is the unit of change: loaded whole, edited through
  its own methods, saved whole, by its id. An aggregate with parts that do have identities (a Category's MenuItems)
  keeps them inside, reachable only through the root.
- *Two factories.* `Event.create(details)` makes a new Event with a new id (a random UUID, made by the domain, not by
  the database, so an Event never exists without one); `Event.restore(id, details)` is how the repository loads one
  back.
- *Behaviour, not just data.* `edit(details)` is the only way to change it; `isUpcomingOn(serviceNight)` answers
  whether it is upcoming: its date is on or after the ServiceNight's date. (Upcoming is not the same as shown:
  guests see at most three upcoming Events, so a fourth is upcoming and still not on the site.)
- *Its invariants live in its parts.* An Event built from value objects can't have a blank title or a negative fee,
  so it needs no checks of its own. An aggregate with a rule that spans several of its parts checks it in its own
  factory and methods, and throws a `DomainError` of its own.

**Rules about many Events at once** (`events/event-lists.ts`) are answered by no one Event, so they are plain
functions beside the aggregate, given the Events and the ServiceNight: a domain service, in DDD's words.
`upcomingShownToGuests` picks what guests see (at most three upcoming Events, soonest first) and `inAdminListOrder`
orders the admin panel's list (the upcoming ones soonest first, then the past ones latest first). An Event has no
start time, so two on the same date are put in the order of their ids: an order that means nothing, but is the
same on every load, so the three guests see never change while the Events don't.

**The repository interface** (`events/event-repository.ts`) sits in the domain beside its aggregate: "all the Events
there are" is a domain idea. It loads and saves whole Events and says nothing of MongoDB.

### 2. Application: the use cases

**`EventService`** (`application/events/event-service.ts`) has one method per use case: `upcomingForGuests`,
`listForAdmin`, `add`, `edit`, `delete`. It orchestrates and decides nothing itself: it works out the current
ServiceNight from the Clock and the ScheduleProvider, loads and saves through the EventRepository, and leaves the
rules to the domain: `event-lists.ts` picks and orders the Events, and each Event says whether it is upcoming. It
is handed domain values (`EventDetails`), never JSON, and hands back Events, or `ListedEvent`s: a read model of its
own, an Event with whether it is upcoming now, which is what the admin panel lists. What it refuses that isn't a
domain rule, an id no Event has, it throws as its own error, `EventNotFoundError`.

It loads every Event and filters them in memory rather than asking MongoDB for "date ≥ tonight". The bar has a few
Events a month, and this way the rule "upcoming" lives in one place, `Event.isUpcomingOn`, instead of a second copy
in a database query. If the list ever grows large, the repository is the place to narrow what it loads.

**The `ScheduleProvider` port** (`application/ports/schedule-provider.ts`) is "what are the bar's hours?". The service
needs the WeeklySchedule; where it comes from is not its business. *Why a port:* the hours belong to VenueSettings,
which an Admin edits and the database keeps, and Events was built before that slice existed. It was first answered by
a temporary adapter with the hours the site shows; when VenueSettings arrived, an adapter that reads them from there
replaced it in one line of the composition root, and neither the service nor its tests changed. A port is written
against what the use case needs, not against what exists today.

### 3. Infrastructure: MongoDB, behind the interface

**`MongoEventRepository`** (`infrastructure/mongo/`) implements `EventRepository` with the native driver: one document
per Event in the `events` collection. `save` replaces the whole document, or adds it when there is none: the
aggregate is saved whole, and the last save wins.

**The mapper** (`mongo/event-document.ts`): `toEventDocument(event)` and `toEvent(document)`. *Why a mapper rather
than storing the Event as it is:* the document's shape is a storage decision (`_id`; `entryFeeCents`, with its
unit in the name; the date as `YYYY-MM-DD` text, because a BSON date is an instant and could shift the day), the
Event's shape is a domain decision. Translated in one place, either can change without the other, and no MongoDB
detail reaches the domain. The way back goes through the domain's own factories, so a document that breaks a rule
is refused rather than turned into an Event that can't exist. The mapper rethrows that refusal as an unexpected
error: the bad value came from the database, not from a client, so it must be logged and answered 500, never
mistaken for a client's invalid input (which a `DomainError` is answered as).

**`VenueSettingsScheduleProvider`** (`infrastructure/schedule/`) is the ScheduleProvider: it reads the
WeeklySchedule from the VenueSettings the repository keeps, at every call, so the hours an Admin saves decide which
Events are upcoming at once, with no restart. Before the first save there are no VenueSettings, so no hours: every
day counts as closed, and an Event is upcoming from its own date in Sofia. (It replaced a temporary adapter that
answered with the hours from `OC.hours` in `js/main.js`.)

### 4. Interface: HTTP at the edge

`src/interface/http/events/` holds three files, one job each:

- **`event-body.ts`: what comes in.** The zod schema of a request body checks every field at once, with a message
  for the Admin per field (`title.en`: "Enter the English title."); `parseBody` turns any failure into one 400
  `VALIDATION_FAILED` that lists them all in `details`. A body that passes is transformed into `EventDetails`, that
  is, domain value objects, which check the same rules again. So the HTTP layer translates the wire format in, and
  the application never sees JSON.
- **`event-json.ts`: what goes out.** A domain object never serialises itself: the HTTP layer decides the wire shape
  (see "The API's wire format" below), so the domain can change without changing the API. Guests get
  `PublicEventJson`; the admin panel gets `AdminEventJson`, which adds the id and whether the Event is upcoming.
- **`events-router.ts`: the routes.** Each handler reads the request, calls one use case and writes the answer. No
  rules, and no try/catch: whatever a use case throws goes to the error handler.

`errors/to-http-error.ts` gives the slice's errors their answers: `EventNotFoundError` → 404 `EVENT_NOT_FOUND`, and
any `DomainError` → 400 (see "Errors").

### 5. Wiring, seeding, testing

- **The composition root** gains the slice's three steps (the repository, the service, the router).
- **The seed** gains a step, `src/seed/steps/events.ts`, with the two Events the site used to list, loaded through
  `POST /admin/events` like any Admin's. The step also says what makes an Event already there (the same date and
  title), for a forced run.
- **The tests**, at two seams. `tests/domain/` checks what the value objects and the Event allow and refuse, and
  ServiceNight across midnight and on closed days, with no HTTP, no database and no clock. `tests/contract/`
  (`admin-events.test.ts`, `public-events.test.ts`) checks the routes over HTTP against the composed app: what a
  client sends and what it gets back, including the Saturday Event still listed at Sunday 01:30 (the test clock's
  moment) and gone once the clock moves on to 03:00. A test that depends on the bar's hours says so by calling
  `givenBarHours(api)` (`tests/support/bar-hours.ts`) first, which saves the bar's hours as VenueSettings; see "The
  hours Events follow".

### A request through every layer: `PUT /admin/events/:id`

1. **interface**: `cors`, then `requireAdmin` checks the token; `express.json` reads the body; the router's
   handler checks it with `parseBody(EventBody, …)`, which answers 400 with `details` or hands back `EventDetails`.
2. **application**: `EventService.edit(id, details)` loads the Event, throws `EventNotFoundError` when there is
   none, edits it, saves it, and works out the current ServiceNight from the Clock and the ScheduleProvider.
3. **infrastructure**: `MongoEventRepository` finds the document and maps it to an Event (`toEvent`); saving maps it
   back (`toEventDocument`) and replaces the document.
4. **domain**: `event.edit(details)`; `ServiceNight.at(now, schedule)`; `event.isUpcomingOn(serviceNight)`.
5. **interface** again: `adminEventJson` shapes the answer: `200 {"id": …, "date": "2026-11-28", …, "upcoming": true}`.
   An `EventNotFoundError` on the way becomes 404 `EVENT_NOT_FOUND` in the error handler instead.

### Following the pattern for another aggregate

1. Check its words in [GLOSSARY.md](GLOSSARY.md), and use them in code and tests.
2. **domain**: its value objects (in `shared/` when other aggregates use them too); the aggregate in
   `src/domain/<aggregate>/`, with a private constructor, `create` and `restore` factories, methods for every
   change, and `DomainError` subclasses for what it refuses; its repository interface beside it; rules about many
   of them at once (which ones guests see, their order) in plain functions beside it, like `event-lists.ts`. (An
   aggregate with no identity to keep, such as VenueSettings, the one of its kind and replaced whole by every save,
   is built like a value object instead, with `of`: see its doc comment.)
3. **application**: its service, a method per use case, given ports and domain values only; its errors beside it.
4. **infrastructure**: its document type and mapper, and its MongoDB repository.
5. **interface**: its request schemas (transformed into domain values), its JSON answers, its router; its error
   codes in `ErrorCode` and their answers in `toHttpError`.
6. **composition root**: its repository, service and router.
7. **seed**: its step in `src/seed/steps/`, added to the list in `src/seed/seed.ts`, which decides what of its kind
   is already there (for a kind with a slug, the same slug) and adds only the rest. For a kind there are many of,
   `collectionStep` does the work, given the admin path, the content and what "the same" means (`sameSlug`), and,
   when adding one takes more than a POST, how it is added (`add`: a Cocktail is added with its photo, in one form
   upload).
8. **tests**: `tests/domain/` for its rules, `tests/contract/` for its routes.

## The composition root

`composeApp({ config, db, clock, logger })` in `src/composition-root.ts` builds the whole object graph: the adapters
first, then the services that take them, then the routers that take the services. Every class says what it needs
in its constructor and stores it in a field; nothing reaches for a global (beyond what every JavaScript runtime
provides, such as `Intl`), and nothing but this function decides
which implementation of a port is used. There is no DI container: a list of `new`s in one readable place is simpler
than a framework that does the same out of sight. Each slice adds its own three steps there: its repository, its
service, its router.

The four arguments are what differs between a real run and a test, so they come from outside:

- `main.ts` passes the env config read from `process.env`, a database from a real `MongoClient`, the system clock,
  and `console`.
- The tests pass a fresh database on an in-memory MongoDB, a fixed clock and a silent logger
  (`tests/support/test-backend.ts`). A test that needs time to pass (a session ending, a rate limit's window
  closing, a Saturday's ServiceNight ending) keeps hold of its `FixedClock` and moves it on with `advance()`.
- The site's browser suite does the same in `tests/support/browser-backend.ts`, a process of its own: an in-memory
  MongoDB, a `FixedClock` (moved on over the process's IPC channel), `listen()` on a free port, then `seed()`. The
  suite runs one shared backend for the whole run and a private one per test that needs its own data or its own
  moment in time (the repo root's `tests/backend.js`). The backend needs no test-only routes for this.

What the database needs before a backend serves it is a step of its own, `prepareDatabase(db)`, also in
`src/composition-root.ts`: `main.ts` awaits it before `composeApp` and `listen`, and so do the test harnesses (a test
backend given `databaseDown: true`, a database that can't be reached, skips it). Today it adds the seven
starting Base spirits to a database that has none (#58, see "Base spirits: the API" below), then the three starting
Sections to a database that has none (#60, "Sections: the API"). It is apart from
`composeApp`, which only builds objects and stays synchronous: a test of a database that is down composes a backend
all the same, standing for one that started before it went down. A step that fails stops the start, as a database
that can't be reached does: the deploy fails, not a guest.

Routers are mounted in the order `composeApp` lists them, behind the admin guard and before the 404 and the error
handler.

## Routes: who may call what

A route's path says who it is for, so who may call it is decided in one place, `http-app.ts`, and not again in
every router:

| Path          | For                                                                        | Token          |
| ------------- | -------------------------------------------------------------------------- | -------------- |
| `/admin/…`    | the admin panel: everything it reads and writes                            | Bearer, always |
| `/public/…`   | the site's guests: read-only content, such as the menu and upcoming Events | none           |
| `/auth/login` | whoever has the password: it is where an Admin gets a token                | none           |
| `/health`     | the host's health checks and the test harnesses                            | none           |
| `/photos/…`   | the site's guests: the photo files (Cocktails' photos, Banners), for `<img>` | none         |

Every router writes its paths in full (`/public/…`, `/admin/…`), so a route's whole path can be read where it is
declared. The guard, `requireAdmin`, is mounted on the `/admin` prefix itself, ahead of the JSON body parser and
every router. So every path under `/admin` needs a token whether or not a route answers it: an admin route can't
be added without the guard, nobody without a token learns which admin routes exist (they get 401, never 404), and
no stranger's request body is parsed there. Paths outside `/admin` never look at the Authorization header.

Every answer under `/public` carries `Cache-Control: no-cache`, set once on the prefix: a browser may keep it but
must ask again before every use, so an Admin who saves and reloads the site sees the change. Asking again is cheap:
Express tags each answer with an ETag, and the backend answers 304, with no body, while nothing has changed.
Every answer under `/admin`, let through or refused, carries `Cache-Control: no-store`, set once on the prefix ahead of
the guard: what an Admin reads (content being changed, a Special night guests can't see yet, its preview) is for them
alone, so no browser or cache on the way keeps a copy.

## The API's wire format

| A value …                      | crosses the API as …                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| a day (an Event's date)        | `"YYYY-MM-DD"`, a day in Sofia                                                       |
| an instant (a session's end)   | ISO 8601 in UTC, `"2026-11-22T07:30:00.000Z"`                                        |
| Money (a price, an entry fee)  | a whole number of euro cents, `1500` for 15 €; never a decimal                       |
| no value (free entry)          | an explicit `null`, in requests and answers alike: a missing field is a mistake      |
| LocalizedText                  | `{ "bg": "…", "en": "…" }`                                                           |
| a list                         | a JSON array, in the order the route promises                                        |

The Events routes:

| Route                       | Request body                         | Answer                                                                                                                                       |
| --------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /public/events`        | none                                 | 200 `[{ date, title, entryFee }]`: at most three upcoming Events, soonest first                                                              |
| `GET /admin/events`         | none                                 | 200 `[{ id, date, title, entryFee, upcoming }]`: every Event, the upcoming ones soonest first, then the past ones latest first               |
| `POST /admin/events`        | `{ date, title: { bg, en }, entryFee }` | 201 the new Event, `{ id, date, title, entryFee, upcoming }`; 400 `VALIDATION_FAILED`                                                     |
| `PUT /admin/events/:id`     | the same, replacing all three        | 200 the Event as it now is; 400 `VALIDATION_FAILED`; 404 `EVENT_NOT_FOUND`                                                                   |
| `DELETE /admin/events/:id`  | none                                 | 204, no body; 404 `EVENT_NOT_FOUND`                                                                                                          |

Every `/admin` route answers 401 `LOGIN_REQUIRED` without a valid token. `entryFee` is required in a request body:
a whole number of cents from 0 up, or `null` for free entry. A fee of 0 stays 0 and is not free entry (see the
glossary). In both lists, Events on the same date come in the order of their ids: an order that means nothing, but
is the same on every load.

## VenueSettings, Categories and Cocktails: the API

The other three aggregates follow the Events slice above, layer by layer: VenueSettings (#36), then Categories (#37),
then Cocktails (#38). Each has its value objects and rules in the domain, a repository interface beside it, a service,
a MongoDB repository with its document mapper, and its request schemas, JSON answers and router. Its routes and error
codes are in the tables below, and the seed has a step for it.

Two things differ from Events, on purpose:

- **Request schemas ask the domain.** A text the domain parses (a phone, an email, a link, a slug, a time of day, a
  closed list's word) is checked by a zod transform that calls the value object's own `parse` (`viaDomain` in
  `interface/http/body-fields.ts`), and the domain's refusal, with its own message, lands on that field. So the rule
  is written once. What zod alone says is what the domain can't say for a field: which keys are required, and a
  number's range where the problem must name its own field (the happy hour's `discountPercent`).
- **Uniqueness is a rule about many.** No two Categories share a Slug, and no two Cocktails. The service asks its
  repository who has the slug and hands the answer to `refuseSlugHeldByAnother` (`domain/shared/duplicate-slug-error.ts`),
  which refuses with `DuplicateSlugError`, answered 409 `DUPLICATE_SLUG`. A Category or a Cocktail keeps its own slug
  when it is edited. The check and the save are two steps, so two Admins adding the same slug at the same instant
  could both pass it: with one shared password and a handful of edits a month, that is accepted for now. A unique
  index on `slug` would close it.

### Routes

Every `/admin` route needs the token (401 `LOGIN_REQUIRED` without it); `/public` ones don't, and answer with
`Cache-Control: no-cache` like every public route. Bodies follow "The API's wire format" above: every field present,
none as a missing key, null where there is no value.

| Slice | Route                          | Request body       | Answer                                                                                         |
| ----- | ------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------- |
| #36   | `GET /public/venue-settings`   | none               | 200 VenueSettings; 404 `VENUE_SETTINGS_NOT_FOUND` until first saved                            |
| #36   | `GET /admin/venue-settings`    | none               | the same                                                                                       |
| #36   | `PUT /admin/venue-settings`    | VenueSettings      | 200 as saved (the first save creates them, every later one replaces them whole); 400. A `happyHour` in it is ignored (#65) |
| #65   | `GET /public/happy-hour`       | none               | 200 HappyHour (the starting one until one is saved; "Happy hour: the API" below)               |
| #65   | `GET /admin/happy-hour`        | none               | the same                                                                                       |
| #65   | `PUT /admin/happy-hour`        | HappyHour          | 200 as saved, less the overrides of what is gone; 400 `VALIDATION_FAILED`                      |
| #37   | `GET /public/categories`       | none               | 200 `{ shots, sets, spirits, sections }` (#60): `sections` every Section in order, each with its public Categories; the old keys each a list of public Categories, always all three ("Sections: the API" below) |
| #37   | `GET /admin/categories`        | none               | 200 `[admin Category]`, every one, hidden items included                                       |
| #37   | `POST /admin/categories`       | Category           | 201 the admin Category; 400 (on `section` too, #60, for one the list doesn't have); 409 `DUPLICATE_SLUG` |
| #37   | `PUT /admin/categories/:id`    | Category           | 200 the admin Category as it now is; 400 (`section` as `POST`); 404 `CATEGORY_NOT_FOUND`; 409 `DUPLICATE_SLUG` |
| #37   | `DELETE /admin/categories/:id` | none               | 204, no body, and it is off every Special night (#48); 404 `CATEGORY_NOT_FOUND`, once it is off them all the same; 500 when a night couldn't be saved without it |
| #38   | `GET /public/cocktails`        | none               | 200 `[public Cocktail]`: the ones not hidden, the Signature ones first                         |
| #38   | `GET /admin/cocktails`         | none               | 200 `[admin Cocktail]`, hidden ones included, the Signature ones first                         |
| #45   | `POST /admin/cocktails`        | Cocktail (JSON), or Cocktail with photo (form upload) | 201 the admin Cocktail; 400; 409 `DUPLICATE_SLUG`, `SIGNATURE_WITHOUT_PHOTO`, `CLASSIC_WITH_PHOTO`, `CLASSIC_FEATURED`; with a photo also 413 `PHOTO_TOO_LARGE`, 415 `UNSUPPORTED_PHOTO` |
| #45   | `PUT /admin/cocktails/:id`     | Cocktail (JSON), or Cocktail with photo (form upload) | 200 the admin Cocktail as it now is: its photo kept (JSON) or replaced (form), or let go when made Classic, the old file gone; 400; 404 `COCKTAIL_NOT_FOUND`; 409 as `POST`; 413, 415 as `POST` |
| #38   | `DELETE /admin/cocktails/:id`  | none               | 204, no body, its photo's file is gone, and it is off every Special night (#48); 404 `COCKTAIL_NOT_FOUND`, once it is off them all the same; 500 when a night couldn't be saved without it |
| #42   | `PUT /admin/cocktails/:id/photo` | form upload: `file`, `alt.bg`, `alt.en` | 200 the admin Cocktail with its new photo (the old one's file is gone); 400; 404 `COCKTAIL_NOT_FOUND`; 409 `CLASSIC_WITH_PHOTO`; 413 `PHOTO_TOO_LARGE`; 415 `UNSUPPORTED_PHOTO` |
| #42   | `PUT /admin/cocktails/:id/photo/alt` | `{ bg, en }` | 200 the admin Cocktail, its photo described anew; 400; 404 `COCKTAIL_NOT_FOUND`, `PHOTO_NOT_FOUND` |
| #45   | `DELETE /admin/cocktails/:id/photo` | none          | always refused: 409 `SIGNATURE_WITHOUT_PHOTO` (a Signature cocktail keeps its photo); 404 `COCKTAIL_NOT_FOUND`, `PHOTO_NOT_FOUND` (a Classic has none) |
| #42   | `GET /photos/<file>`           | none               | 200 the WebP file from the database, kept a year (`immutable`), with its ETag (304 to a matching `If-None-Match`), `nosniff`; 404 `ROUTE_NOT_FOUND` |

**Two public menu reads, by the user's decision.** #29 planned one public "menu" read; the user replaced it with
`GET /public/cocktails` and `GET /public/categories` (#33's decisions). Each slice then owns its own route, the menu
page asks for both at once, and the home page, which shows the Cocktails (carousel, index) but not the Categories,
asks for only what it shows.

### Shapes

```
VenueSettings  { weeklySchedule: { monday … sunday: { opensAt: "18:00", closesAt: "03:00" } | null },
                 happyHour: { from: "18:00", to: "20:00", discountPercent: 50 },   // read only: worked out from the HappyHour (#65)
                 contacts: { reservationPhone: "+359 899 666 633", generalEmail: "oscarclub.sf@gmail.com",
                             eventsEmail: "events@oscarclubsofia.com", eventsPhone: "+359 883 30 50 55",
                             address: { bg, en }, mapsUrl: "https://www.google.com/maps/dir/?api=1&destination=…",
                             instagramHandle: "oscarclub_official", facebookUrl: "https://www.facebook.com/OscarClub.sf" } }

Category (sent)     { slug, section: the id of a Section on the list (#60; "shots", "sets", "spirits" to start), name: { bg, en },
                      servingSize: { bg: "0,5 l", en: "0.5 l" } | null, position: 1…,
                      items: [{ id: string | null, name: { bg, en }, note: { bg, en } | null,
                                price: cents | null, hidden: boolean }] }
admin Category      the same, plus the Category's `id`, and every item's `id` (never null)
public Category     { id, slug, name, servingSize, items: [{ id, name, note, price }] }: visible items only, in order.
                      The ids are there because the happy hour's discount overrides are keyed by them (#65): the
                      site matches a Category or item to its override by `id`. The public item is the same as the
                      admin's but for `hidden`; the public Category has no `position` or `section`.

Cocktail (sent)     { slug, name: "Tarator", signature: boolean, slogan: { bg, en } | null,
                      description: { bg, en } | null, ingredients: { bg, en }, baseSpirit, volumeMl: 280, price: cents,
                      accentColour | null, featured: boolean, hidden: boolean, position: 1… }
                      A Signature cocktail (signature: true) sends slogan, description and accentColour; a Classic may
                      leave them out or send null.
Cocktail with photo a form upload: `details` (the Cocktail as JSON text), `file` (the photo), `alt.bg`, `alt.en`
admin Cocktail      the Cocktail, plus `id` and `photo` (a Signature cocktail's; null for a Classic):
                      { path: "photos/3f2a9c….webp", width: 1120, height: 1132, alt: { bg, en } } | null
public Cocktail     the same without `hidden` and `position` (the list's order is the position), but with its `id`:
                      the happy hour's discount overrides are keyed by it (#65), so the site can match them
```

A photo's `path` is from the backend's own root: the site puts the backend's address in front (`OC.backend`). It is
a path, not a full address, because behind a host's proxy the backend can't be sure of its own. `width` and `height`
are the file's, for the `<img>`, so the page keeps the photo's space before the file arrives.

- **Order.** Categories: each Section's by position; in the admin list, by their Sections' order first, and one in a
  Section that is gone last (#60). Cocktails: the Signature ones by position, then the Classic ones
  by theirs; each kind counts its positions on its own, so a Signature cocktail and a Classic may both be 1 (#45).
  Items: the order sent. Where positions are equal, by id, as an Event's list is: an order that means nothing, but is
  the same on every load.
- **Items** belong to their Category. In a `PUT`, an item sent with its `id` stays that item, a `null` id makes a new
  one, and an item left out is removed. A `POST` has no items yet to name, so every id in it is null. An id the
  Category doesn't have, or the same id twice, is 400 `VALIDATION_FAILED` with a detail on that item's id
  (`items.3.id`), so the admin panel can show it next to the item. The schema asks the Category's rule for an id
  given twice; an id the Category doesn't have depends on the Category as saved, so no schema can see it, and
  `toHttpError` puts the Category's refusal (`UnknownMenuItemError`, which says which item) on that id.
- **An unconfirmed price** is `null`; a price of `0` is a price. A Cocktail's price is never null.
- **The carousel copy lives on the Cocktail**, by the user's decision: a Signature cocktail's `slogan`,
  `description` and `accentColour` are required, so any Signature cocktail can be featured. A Classic needs none
  (#45): left out or null, they are kept as null.
- **Validation** is 400 `VALIDATION_FAILED` with a `details` entry per problem, each with a message for the Admin,
  named by the field's path (`discountPercent`, `weeklySchedule.saturday.closesAt`, `items.1.price`). A
  test asks only for a detail on the field it broke or on a field inside it, so a rule across fields (a day that
  opens and closes at the same time, a happy hour that doesn't start before it ends) may be reported on the object
  that holds them or on one of its fields.

### The rules, and why each is there

The value objects' doc comments say each rule in full. The tests pin only what #29 and the user's decisions ask for,
or what keeps the site working:

- **#29's model:** a Slug is lower-case Latin letters and digits with single hyphens between them, and unique among
  its kind (409); a Position is a whole number from 1; a HappyHour's main discount is a whole 1–100, and an override 0–100; LocalizedText is never
  blank in either language (so neither is a serving size, a slogan or a description); a Cocktail's name isn't
  blank, its volume is whole millilitres above 0, its accent colour comes from `ACCENT_COLOURS`, and its base spirit
  is one of the Base spirits the Admin keeps (#58: "Base spirits: the API" below).
- **Phones are international** (`+` and the country code): the site makes a `tel:` link of the digits, which dials
  the bar from a foreign phone only in that form. How the digits are grouped is left as written.
- **An Instagram handle is the handle, not a link:** the site builds the profile link, the message link and the "@…"
  from it.
- **Every contact is required, the general email, the Maps link and the Facebook page included** (the user's
  decision): the site then reads all of them from the backend, and none has to stay written in the HTML (#39).
- **A web link (the Maps link, the Facebook page) starts with `http://` or `https://`:** the site writes it into an
  `<a href>`, where a `javascript:` link would run on the bar's own page and a link without its scheme would lead to
  a page of the site that doesn't exist. Where it leads is the Admin's business.
- **A happy hour's night starts before it ends, read as a night's hours** (#65, replacing the old "noon or later, the same evening" rule): a time from 12:00 on is that evening, a time before 12:00 is after midnight ("Happy hour: the API" above).
- **An address is written "<street>, <postcode> <city>", in each language:** the site cuts it at its last ", " and
  reads a postcode that starts with a figure, then the city, for the footer, the visit section and the JSON-LD; the
  admin panel checks it the same way. One it couldn't cut is 400 on that language's field (`contacts.address.en`).
- **A Signature cocktail always has a photo; a Classic never has one, and is never featured** (the user's decisions,
  #45, which replace #42's "a featured Cocktail has a photo"). The menu card and the carousel show a Signature
  cocktail by its photo; a Classic is a row of the menu's classics list. So a new Signature cocktail comes with its
  photo, in one form upload (the admin panel and the seed add it so, featured at once if it is to be); its photo can
  be replaced, never taken away; a Classic made Signature brings its photo in the same form upload; a Signature
  cocktail made Classic lets its photo go, and the file goes too. Breaking one is 409: `SIGNATURE_WITHOUT_PHOTO`,
  `CLASSIC_WITH_PHOTO` or `CLASSIC_FEATURED`. The details and the photo are checked as one body, so one 400 names
  every field of both.
- **A document stored before #45** has no `signature`: every Cocktail was a Signature one then, so it reads as one.
  One that breaks a rule (a Signature cocktail without a photo, which #42 allowed when it was not featured) is never
  read as a Cocktail: the list it is in answers 500 and the backend logs which document. Check for such documents
  before deploying #45 over a database an Admin has used.
- **A photo's alt text comes with it**, required in both languages; with no photo there is no alt text. They are one
  value, `Photo`, so neither can be there without the other.
- **A photo's file name is one plain name** (letters, digits, `-`, `_`, one extension): it is the photo's key in the
  database and ends up in its address, so it can't name a folder or reach past `/photos/`.

What the tests leave open, and what was chosen: the wording of every message (the domain's own, for what a value
object refuses); the order of `details` (the schema's field order); equal positions (ordered by id, as Events are);
a rule across fields (a day that opens and closes at the same time, a happy hour that doesn't start before it ends)
is reported on the object that holds it. A phone has 7 to 15 digits, which international numbers have; an email's
domain has a dot; a web link has a host after its scheme.

### The hours Events follow

`tests/contract/venue-settings-schedule.test.ts` is the dependency-inversion exercise: the hours an Admin saves decide
which Events are upcoming (Saturday's closing time moved to 23:00, and Saturday's Event is gone at 01:30 on Sunday).
Only the adapter behind `ScheduleProvider` changed, in the composition root; the Events code is as it was.

**Before the first save** there are no VenueSettings, and the user decided what that means: the venue reads answer
404 `VENUE_SETTINGS_NOT_FOUND`, and for Events no schedule means every day counts as closed, so an Event is upcoming
from its own date in Sofia (at 01:30 on Sunday, Saturday's Event is gone and Sunday's is listed). The seed always
creates VenueSettings, so a seeded backend never meets this.

**The Events tests stay unchanged.** Some of them expect the bar's hours (Saturday's Event still listed at 01:30 on
Sunday), and a backend with no VenueSettings has none. So every Events test that depends on the hours calls
`givenBarHours(api)` (`tests/support/bar-hours.ts`) before it adds its Events, and that helper saves the bar's hours
as VenueSettings through the admin API. The VenueSettings tests never call it, so they still meet a backend with no
VenueSettings when they mean to (the 404s, the calendar-day rule), and a test that saves its own hours (a closed
Saturday) is never overwritten by it.

### Adding another aggregate

"Following the pattern for another aggregate" above is the list. Two things these three taught that it doesn't say:
an aggregate that is loaded back from the database needs a `restore` factory beside `create` (a Category's keeps its
MenuItems' ids), which refuses what `create` refuses (a Cocktail's blank name, a Category's item listed twice), since
a stored document can break a rule; and a rule about many (slug uniqueness, an order) goes in a plain function beside the aggregate or in
the service that asks the repository, never in one instance.

## Base spirits: the API (#58)

A Base spirit (see the glossary) is what a Cocktail is built on, and what guests filter the menu's cocktails by. Until
#58 it was a fixed list of seven, written in four places (the domain, the admin panel, both menu pages); now it is a
list the Admin keeps, built through every layer as the aggregates above are: `BaseSpirit` (`domain/base-spirits/`),
its repository on MongoDB's `baseSpirits` collection, `BaseSpiritService` and `baseSpiritsRouter`. A Base spirit is
its id, its name in both languages and its Position. The admin panel keeps the list at the top of its «Коктейли»
section; the menu pages make a chip of the filter for each one a Cocktail is on.

| Route                             | Request body          | Answer                                                                                  |
| --------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| `GET /public/base-spirits`        | none                  | 200 `[public Base spirit]`, in order (`Cache-Control: no-cache`, as every public read)   |
| `GET /admin/base-spirits`         | none                  | 200 `[admin Base spirit]`, in order                                                     |
| `POST /admin/base-spirits`        | Base spirit           | 201 the admin Base spirit, with a new id; 400                                           |
| `PUT /admin/base-spirits/:id`     | Base spirit           | 200 the admin Base spirit as it now is (renamed, moved); 400; 404 `BASE_SPIRIT_NOT_FOUND` |
| `DELETE /admin/base-spirits/:id`  | none                  | 204, no body; 404 `BASE_SPIRIT_NOT_FOUND`; 409 `BASE_SPIRIT_IN_USE` while a Cocktail is on it |

```
Base spirit (sent)   { name: { bg: "Водка", en: "Vodka" }, position: 1… }
admin Base spirit    { id, name: { bg, en }, position }
public Base spirit   { id, name: { bg, en } }   (the list's order is the position, as the public Cocktails')
```

- **Order:** by position, then by id where positions are equal, as Categories and Cocktails are. Moving one is a `PUT`
  of each one whose position changes, as the admin panel moves a Category.
- **Ids never change.** A Cocktail names its base by id (`baseSpirit` in its JSON, unchanged by #58), so renaming one
  renames it on every Cocktail at once. The seven every backend starts with keep the ids the Cocktails stored before
  #58 name (`vodka`, `whiskey`, `rum`, `tequila`, `gin`, `cognac`, `soju`); one an Admin adds gets a random UUID.
- **A Cocktail is on one of the list:** its add and its edit are refused when its `baseSpirit` isn't, 400
  `VALIDATION_FAILED` with a detail on `baseSpirit` (the service asks the list; the schema only refuses a blank one).
  It isn't checked when a Cocktail is read: one stored on a base that is gone still loads, and guests get it as ever,
  under the menu's «Всички» only, since no chip is made for a base that isn't on the list.
- **One a Cocktail is on can't be deleted**, a Hidden one too: 409 `BASE_SPIRIT_IN_USE`; the admin panel names the
  Cocktails on it. The check and the delete are two steps, so a Cocktail saved onto a base at the instant the base
  is deleted could keep it. With one shared password and a handful of edits a month that is accepted: the Cocktail
  still loads (above), and its next save asks for a base on the list.
- **No rule on names beyond LocalizedText's:** two Base spirits may share a name, as nothing on the site breaks.

**The starting list.** Every backend, as it starts (`prepareDatabase`, "The composition root" above), adds the seven
the menu always had, at positions 1 to 7, to a database that holds no Base spirit (`addStartingBaseSpirits`). So the
live database gets them on its first start after #58, under the ids its Cocktails already name, and every test backend
and the browser suite's have them too. It is "when none", not "each one missing", so a base an Admin deleted stays
gone. What that costs, accepted: an Admin who deletes every base gets the seven back on the next start (a deploy, a
restart). Two backends starting at once on an empty collection (Northflank starting a new one while the old one still
runs) both add them: each is added only when its id isn't there (`addIfAbsent`, an upsert), so they end up there once.
The seed leaves them out ("The seed" below).

## Happy hour: the API (#65)

The happy hour is the bar's own to set (#65). Until then it was three fields inside the VenueSettings (a start, an end,
one percentage, every evening, no switch). It is now an aggregate of its own, built through every layer as the others
are: `HappyHour` (`domain/happy-hour/`), its repository on MongoDB's `happyHour` collection (one document, replaced
whole by every save), `HappyHourService` and `happyHourRouter`. It is a singleton like the VenueSettings: no id, no
list.

| Route                     | Request body | Answer                                                                                      |
| ------------------------- | ------------ | ------------------------------------------------------------------------------------------- |
| `GET /public/happy-hour`  | none         | 200 HappyHour (the starting one until one is saved)                                         |
| `GET /admin/happy-hour`   | none         | the same                                                                                    |
| `PUT /admin/happy-hour`   | HappyHour    | 200 as saved, whole, less the overrides of what is gone (below); 400 `VALIDATION_FAILED`    |

```
HappyHour { on: true,
            week: { monday: null, tuesday: null, wednesday: { from: "18:00", to: "20:00" },
                    …all seven keys, null for a night with none },
            discountPercent: 50,                                  // the main one, 1…100
            note: { bg, en } | null,                              // both languages or none, each at most 200 characters
            categories: { "signature": 30, "<categoryId>": 0 },   // 0…100 each, 0 = left out
            drinks: { "<cocktailId or menuItemId>": 40 } }        // 0…100 each, 0 = left out
```

- **A night's window (the "noon" rule, replaced).** A window is written on the weekday of its evening and read the way a
  night's hours are: a time from 12:00 on is that evening, a time before 12:00 is after midnight. It must start before it
  ends on that reading. So 18:00–20:00, 23:00–01:00 and 00:30–01:30 (that night's small hours) are windows, and
  10:00–12:00, 20:00–18:00 and 18:00–18:00 are refused. Before #65 a happy hour had to start at noon or later and end the
  same evening, because `OC.status` could not read one across midnight; the new site reads it as a night's hours.
- **Not tied to the opening hours.** A window may be on a closed night or reach past closing; the site shows only the
  part inside that night's hours. Changing the hours never breaks a saved happy hour.
- **The percentage rule lives in the domain:** `happyHour.percentFor({ category, drink })` is the drink's override, else
  its category's, else the main percentage. 0 means "not in the happy hour". A category's key is `signature` or `classic`
  for a Cocktail, a Category's id for a MenuItem.
- **Ids that no longer exist are dropped, on save and on read** (the service knows the menu; the domain doesn't):
  `HappyHour.withoutUnknown` removes the overrides of a Category, a Cocktail or a MenuItem that is gone. Deleting a drink
  or a category never touches the happy hour. A hidden drink is not deleted, so its override stays.
- **Which field a 400 names:** `on`, `week` and `week.<weekday>` (missing, or a window that doesn't start before it ends),
  `week.<weekday>.from` / `.to` (not HH:MM), `discountPercent` (not a whole number from 1 to 100), `note` (not `{ bg, en }`
  or null; longer than 200 characters in either language), `note.bg` / `note.en` (that language missing or blank: a note
  in one language only), `categories`, `drinks`, `categories.<key>` and `drinks.<id>` (not a whole number from 0 to 100).
  An id nobody has is not refused: it is dropped.
- **A special night's own items and prices are never discounted**, and its overrides are not asked for: the HappyHour
  names only the regular menu's drinks.

**The starting happy hour.** Every backend, as it starts (`prepareDatabase`), stores one when none is kept
(`addStartingHappyHour`): built from the stored VenueSettings document's old `happyHour` (on, **every** weekday that
window, that percentage, no note, no overrides), else 18:00–20:00 every day at 50 %. So the live site reads as it did on
the first deploy. As for Base spirits it is "when none": one an Admin saved, switched off included, is never replaced, and
two backends starting at once keep the first (`addIfAbsent`). `GET`s answer the same starting one if the database somehow
has none. The seed leaves it out ("The seed" below): every backend has added it before the seed runs, and it is the same
18:00–20:00 every night at 50 % the seed's venue settings used to carry.

**Compatibility with the site as it is live (H13).** The live site (old JS) reads `happyHour { from, to, discountPercent }`
from `GET /public/venue-settings` and crashes without it, and the old admin panel sends it in `PUT /admin/venue-settings`.
Until the new site is uploaded, both keep working:

- `GET /public/venue-settings`, `GET` and `PUT /admin/venue-settings` still answer `happyHour: { from, to, discountPercent }`,
  worked out from the HappyHour (`HappyHour.asOneWindow`): the first weekday, Monday first, that has a window, and the main
  percentage. While the happy hour is off, or no weekday has a window, it keeps the last saved values: those the VenueSettings
  were last saved with before #65 (the stored document keeps its old `happyHour`: a save sets the other fields and leaves
  it, `findOldHappyHour`), else 18:00–20:00, 50 %.
- `PUT /admin/venue-settings` takes `happyHour` as optional and **ignores** it (zod drops it, unread, even a bad one), so
  the old panel can still save hours and contacts. An edit in the old panel's happy hour fields does nothing; the hand-off
  note says to use the new «Happy hour» tab.
- Dropping both is a follow-up after the FTP upload, like #64.

## Sections: the API (#60)

A Section (see the glossary) is a part of the menu that holds Categories. Until #60 there were three, fixed in code
(`SECTIONS` in the domain, the admin panel's «Раздел» list, the menu page's `#shots` / `#spirits` HTML); now they are
a list the Admin keeps, built through every layer as Base spirits are: `Section` (`domain/sections/`), its
repository on MongoDB's `sections` collection, `SectionService` and `sectionsRouter` (#61). A Section is its id, its
Slug, its name and optional description in both languages, its Look and its Position. A Category names its Section by
id (`section` in its JSON, unchanged by #60). The admin panel keeps the list at the top of «Категории» (#62); the menu
page draws one part per Section, after the cocktails (#63).

| Route                          | Request body | Answer                                                                                                     |
| ------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------- |
| `GET /admin/sections`          | none         | 200 `[admin Section]`, in order                                                                            |
| `POST /admin/sections`         | Section      | 201 the admin Section, with a new UUID; 400; 409 `DUPLICATE_SLUG`                                          |
| `PUT /admin/sections/:id`      | Section      | 200 the admin Section as it now is; 400; 404 `SECTION_NOT_FOUND`; 409 `DUPLICATE_SLUG`                     |
| `DELETE /admin/sections/:id`   | none         | 204, no body; 404 `SECTION_NOT_FOUND`; 409 `SECTION_IN_USE` while it holds a Category                      |

Guests read the Sections in `GET /public/categories` (no `/public/sections`: one read gives the page the Sections and
their Categories at once):

```
Section (sent)          { slug, name: { bg, en }, description: { bg, en } | null, look: "list" | "accordion", position: 1… }
admin Section           { id, slug, name, description, look, position }
public Section          { id, slug, look, name, description, categories: [public Category] }
GET /public/categories  { shots: [public Category], sets: […], spirits: […], sections: [public Section] }
```

- **Order:** by position, then by id where positions are equal. Moving one is a `PUT` of each one whose position
  changes. Within a Section, its Categories by position, as before.
- **`sections` has every Section**, one with no Category too: the site hides one with nothing to show. A Category whose
  Section is gone (saved into it at the instant it was deleted) is left out of every Section and every old key, so the
  menu still reads; the admin list shows it last. It is not checked as it is read, as a Cocktail's base isn't.
- **The old keys** (`shots`, `sets`, `spirits`) are kept for the site from before #60, which stays up until the new one
  is uploaded ("Deploying #60" above): each is the Categories of the Section with that **id**, whatever its slug or
  name now, and empty once it is deleted. A Category in a Section an Admin added is in none of them. The night's
  `menu.regular.categories` is written by the same code (`publicCategoriesJson`), so it has both too. #64 removes the
  old keys, once the new site is up.
- **Ids never change**, and the three every backend starts with keep the ids every Category stored before #60 names
  (`shots`, `sets`, `spirits`), which are their slugs too, so `/mainmenu/#shots` and `#spirits` keep landing. One an
  Admin adds gets a random UUID.
- **A slug** is a SectionSlug: a Slug that is never one of the menu page's own ids or prefixes
  (`domain/sections/reserved-page-ids.ts`, mirrored by hand in a comment in `js/main.js`; the site's
  `tests/60-sections-menu.spec.js` checks every id on the menu page against it), and unique among Sections
  (409 `DUPLICATE_SLUG`). There is no rule between a Section's slug and a Category's or a Cocktail's (see #60): the
  Section `shots` holds the Category `shots`. The page gives the Section its slug as its id, and a Category or
  Cocktail with the same one falls back to another (`OC.freeId`). A slug can be changed; old links to it then stop
  landing. A stored Section is checked as it is read, as every document is, and a backend reads every Section as it
  starts (`addStartingSections`), so **before you add a reserved id or prefix, check that no stored Section has a slug
  it would take**: otherwise the backend that brings the new id won't start (and a backend already up answers 500 to
  every read that loads the Sections).
- **A description** is a SectionDescription: both languages or neither (`null`), each at most 300 characters once the
  spaces at either end are taken off (counted as JavaScript's `.length` counts them, as the admin panel checks them
  before it sends: it cuts nothing, and tells the admin next to the box that is too long).
- **A look** is `list` or `accordion`.
- **Which field a 400 names**, for the admin panel to put each message next to its input (each detail is
  `{ field, message }`; one request can have several):

  | Field                              | When                                                                                       |
  | ---------------------------------- | ------------------------------------------------------------------------------------------ |
  | `slug`                             | missing or not text; not a Slug (capitals, Cyrillic, …); one of the page's own ids or prefixes |
  | `name`                             | missing, or not `{ bg, en }`                                                               |
  | `name.bg`, `name.en`               | that language missing or blank                                                             |
  | `description`                      | missing (`null` is how to send none), or neither `{ bg, en }` nor `null`; longer than 300 characters in either language (the message names which) |
  | `description.bg`, `description.en` | that language missing or blank: a description in one language only is refused here         |
  | `look`                             | missing, or neither `list` nor `accordion`                                                 |
  | `position`                         | missing, not a whole number, or below 1                                                    |
- **A Category is in a Section on the list:** its add and its edit are refused when its `section` isn't, 400
  `VALIDATION_FAILED` with a detail on `section`, as before #60 (the service asks the list; the schema only refuses a
  blank one).
- **One that holds a Category can't be deleted**, a Category with every item Hidden too: 409 `SECTION_IN_USE`, whose
  message names the Categories (in English; the admin panel names them in its own words). An empty one can be deleted,
  a starting one too. The check and the delete are two steps, so a Category saved into a Section at the instant it is
  deleted could keep it: with one shared password and a handful of edits a month that is accepted. The Category still
  loads, is left off the menu (above), and its next save asks for a Section on the list.

**The starting list.** Every backend, as it starts (`prepareDatabase`), adds the three the menu always had to a
database that holds no Section (`addStartingSections`): `shots` «Шотове» / "Shots" (List), `sets` «Сетове» / "Sets"
(List), `spirits` «Спиртни напитки» / "Spirits" (Accordion, described «Уиски, джин, вино, бира. Мерим по 50 ml,
текилата по 25.» / "Whisky, gin, wine, beer. We pour 50 ml, tequila 25."), at positions 1 to 3. As for Base spirits it
is "when none", not "each one missing", so a Section an Admin deleted stays gone; an Admin who deletes all three gets
them back on the next start (accepted); and two backends starting at once add each once (`addIfAbsent`). The seed
leaves them out ("The seed" below).

## Special nights: the API (#47, #48, #49, #50, #59)

A Special night (see the glossary) is a themed night the bar runs: a title, an optional short text, a Banner and a
menu of its own. #47 built the night itself, through every layer, as the aggregates above are built: `SpecialNight`
(`domain/special-nights/`), its repository on MongoDB's `specialNights` collection, `SpecialNightService` and
`specialNightsRouter`. #48 gave it its menu. #49 switches one on and off, and serves the one that is On to the menu
page, which shows it in place of the regular menu. #50 lets an Admin preview any night there, on or off. #59 lets a
night show the regular menu under its own (the glossary's Shows the regular menu). The admin panel's «Специални
вечери» section uses the admin routes.

| Route                                    | Request body                                       | Answer                                                                                     |
| ---------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /admin/special-nights`              | none                                               | 200 `[admin Special night]`, every one, by Bulgarian title (ties by id)                    |
| `POST /admin/special-nights`             | Special night with Banner (form upload)            | 201 the admin Special night; 400 (a form without its `file`, or not a form, names `file`); 413 `PHOTO_TOO_LARGE`; 415 `UNSUPPORTED_PHOTO` |
| `PUT /admin/special-nights/:id`          | Special night (JSON), or with a Banner (form upload) | 200 the admin Special night as it now is: its Banner kept and described by `alt` (JSON), or replaced (form), the old file gone; 400; 404 `SPECIAL_NIGHT_NOT_FOUND`; 409 `SPECIAL_NIGHT_MENU_EMPTY` (#49: the night that is on, left with no line and, #59, the regular menu not shown under it); 413, 415 as `POST` |
| `DELETE /admin/special-nights/:id`       | none                                               | 204, no body, and its Banner's file is gone; 404 `SPECIAL_NIGHT_NOT_FOUND`; 409 `SPECIAL_NIGHT_ON` (#49: the night that is on; switch it off first) |
| `POST /admin/special-nights/:id/duplicate` | none                                             | 201 the copy (see below), off; 404 `SPECIAL_NIGHT_NOT_FOUND`                               |
| `POST /admin/special-nights/:id/on`     | none                                               | 204, no body: it is the night that is On, in place of any other, in one change (#49); 404 `SPECIAL_NIGHT_NOT_FOUND`; 409 `SPECIAL_NIGHT_MENU_EMPTY` (no line on its menu, and the regular menu not shown under it) |
| `POST /admin/special-nights/:id/off`    | none                                               | 204, no body: no night is On, if it was the one; one that isn't is left as it is (#49); 404 `SPECIAL_NIGHT_NOT_FOUND` |
| `GET /public/special-night`              | none                                               | 200 the guest Special night that is On, or `null` while none is (#49), `no-cache` as every public read |
| `GET /admin/special-nights/:id/preview`  | none                                               | 200 the guest Special night with that id, on or off, as guests would see it were it On (#50), `no-store` as every admin answer; 404 `SPECIAL_NIGHT_NOT_FOUND` |
| `DELETE /admin/special-nights/:id/banner` | none                                              | always refused: 409 `BANNER_REQUIRED` (a night keeps its Banner); 404 `SPECIAL_NIGHT_NOT_FOUND` |

```
Special night (sent)       { title: { bg, en }, shortText: { bg, en } | null, menu, showsRegularMenu?: boolean,
                             alt: { bg, en } }: the alt text of the Banner it keeps, which every Save sends as the form
                             holds it. showsRegularMenu (#59) may be left out: a POST is then off, a PUT keeps it as is
Special night with Banner  a form upload: `details` ({ title, shortText, menu, showsRegularMenu? } as JSON text),
                             `file` (the Banner), `alt.bg`, `alt.en`
menu (sent)                { ownGroups: [{ id: string | null, name: { bg, en }, servingSize: { bg, en } | null,
                                           items: [{ id: string | null, name, note, price: cents | null, hidden }] }],
                             picks: [{ kind: "cocktail" | "category", id, nightPrice: cents | null }] }
                             both lists required, either may be empty; each in the Admin's order
admin Special night        { id, title, shortText, menu (every group's and item's `id` never null),
                             showsRegularMenu: boolean (#59, always there),
                             banner: { path: "photos/3f2a9c….webp", width: 1920, height: 640, alt: { bg, en } },
                             on: boolean (#49: whether it is the night that is On; at most one is) }
guest Special night (#49)  { title, shortText, banner (as above),
                             menu: { ownGroups: [{ id, name, servingSize, items: [public MenuItem] }],
                                     signatureCocktails: [public Cocktail, its `price` the one on the night],
                                     classicCocktails: [public Cocktail, the same],
                                     categories: [public Category],
                                     regular: null | { cocktails: [public Cocktail],
                                                       categories: { shots, sets, spirits, sections } } } }
                             the Guest menu (below): only what guests see, each part in the Admin's order; each
                             public Cocktail, Category and MenuItem in it carries its `id` (#65), as on the regular
                             menu, since it is written by the same code;
                             `regular` (#59) null while the night doesn't show the regular menu, else that menu as
                             GET /public/cocktails and GET /public/categories answer it now, less what the night picks
```

- **The Banner is required.** A new night comes with it, in one form upload, and a night never is without it: it is
  replaced (a `PUT` with a form upload) or described anew (a `PUT` as JSON), never taken away. The domain's type says
  so (`banner: Photo`); `create`, `edit` and `restore` refuse a night without one with `BannerRequiredError` all the
  same, for a caller whose type doesn't; and `removeBanner` is always refused with it, as a Signature cocktail's
  `removePhoto` is.
- **Its file goes when it isn't used.** A replaced Banner's file is discarded once the change is saved, and a deleted
  night's with it, the same order a Cocktail's photo keeps (`application/photos/photo-files.ts`).
- **The menu is saved with the night**, in the same one call as everything else in its form (there is no `PATCH`:
  CORS allows GET, POST, PUT and DELETE). The domain keeps it in `special-night-menu.ts` (a `SpecialNightMenu`), inside
  the aggregate: `SpecialNight` holds its Own groups and Picks and changes them only in `edit`, through `menuKept`, so
  the menu's rules hold for every save. A night may be saved with an empty menu, a draft, while it is off (#49: see
  "On", below).
- **Own groups and their MenuItems keep their ids**, as a Category's items do, by the same rule (`itemsKept`, which
  `Category` exports): in a `PUT`, one sent with its `id` stays that one, a `null` id makes a new one, one left out is
  removed. A group's MenuItems belong to it: an item id another group has is unknown to this one. Their ids are kept
  only within their night, so a copy of the night has the same ones (see Duplicate). The same id twice is 400 with a
  detail on the second one's id (`menu.ownGroups.1.id`, `menu.ownGroups.0.items.1.id`): the schema asks the menu's
  own rules (`refuseRepeatedGroups`, `refuseRepeatedItems`, both the one rule `refuseRepeatedIds`) through
  `eachIdOnce`, as a Category's schema does. A group's MenuItems are sent, answered and kept as a Category's are, by
  the same code (`interface/http/menu-items/`, `infrastructure/mongo/menu-item-document.ts`). An id the night doesn't have depends on the
  night as saved, so the night refuses it when it is edited (`UnknownOwnGroupError`, `UnknownOwnItemError`, each
  saying which group and which item) and `toHttpError` puts it on that id. A group's id is its part's anchor on the
  menu page (#49), so the guest JSON gives it. That is on purpose: the id is random, opens nothing without a Session,
  and stays the same across edits, so a link to a group (`/mainmenu/#<id>`, carried by the language switch too) keeps
  working while the group is on the night. The admin and guest JSON write a group with one helper (`ownGroupJson`,
  given how to write a MenuItem); the stored document has its own, in its layer.
- **A Pick is `{ kind, id, nightPrice }`**: a `PickRef` (`{ kind, id }`, which Cocktail or Category it is of, which
  also names it on the night, since a night picks each one once) and its Night price. One shape for both kinds, so the one rule about a Night price is a refusal
  of its own, not a field left out: a Night price on a picked Category is 400 on that Pick's `nightPrice`
  (`NightPriceOnCategoryError`, which the schema asks of the domain), and a negative one too (it is Money). The same
  Cocktail or Category picked twice is 400 on the second one's `id` (`DuplicatePickError`, a `RepeatedIdError` by the
  same rule `refuseRepeatedIds`, a Pick named by its kind and its id). The Picks are kept by id,
  in the Admin's order; the guests' order of the parts is fixed (below), so the Admin's order matters only within a
  part.
- **A night never points at something gone.** Before a night is saved, the service asks the Cocktails' and the
  Categories' repositories what there is and hands it to `refuseUnknownPicks` (a rule about the night and the regular
  menu at once): a Pick of a Cocktail or Category the regular menu doesn't have (deleted meanwhile, in another tab) is
  400 on that Pick's `id` (`UnknownPickError`), for a new night as for a change.
- **Deleting from the regular menu drops the Pick from every night**, in the same request: `CocktailService.delete`
  and `CategoryService.delete` delete first, then call `dropFromEveryNight` (`application/special-nights/drop-picks.ts`),
  which loads each night, takes the Pick off through the night's own `dropPick` and saves the night whole; never a
  raw `$pull` that would go round the aggregate. There are no transactions (one MongoDB server, no replica set), so
  the delete and the saves are separate steps, in that order, and what that costs is accepted:
  - *A night that can't be saved* is passed over, and every other night is still tried; then the failures are thrown
    together (an `AggregateError` saying what was deleted), answered 500 and logged. The thing is gone by then, and
    that night still names it: the Guest menu passes that Pick over, the next save of the night refuses it (so the
    admin panel lets a Pick of something it can't find go), and the same delete asked again drops it, since a delete
    of something gone already still runs the drop before it answers 404.
  - *A lost update.* A night an Admin saves between the drop's load of it and its save of it loses that save: the
    night is saved whole, as loaded, less the Pick. And a night saved at the very moment of the delete may still name
    the thing, as above. Both need the delete and that night's save at once, and show on reload.
- **The Guest menu** (the glossary's word) is computed in the domain, by `guestMenuOf({ night, cocktails, categories, sections })`
  (`domain/special-nights/guest-menu.ts`), given the night and the regular menu as it is now, every Cocktail and
  Category, hidden ones included: its Own groups with only their shown MenuItems (by the Category's own rule,
  `itemsShownToGuests`, which `category.ts` exports; a group with none left out); the
  picked Signature cocktails, then the picked Classic ones, each `{ cocktail, price }`, the Cocktail itself and its
  Night price or else its own; then the picked Categories, the Category itself (so its hidden MenuItems stay hidden by
  `itemsShownToGuests`), one with nothing to show left out. A hidden Cocktail and a Pick of something gone are left
  out. Picks are live: a price changed on the regular menu, or a Cocktail made Classic, shows at once.
  `GET /public/special-night` serves it (#49): `SpecialNightService.onForGuests()` gives the night that is On with its
  Guest menu (a `NightForGuests`, `{ night, menu }`), and `guestSpecialNightJson` writes it with `publicCocktailJson`
  (its `price` the Guest menu's), `publicCategoryJson` and, for the Own groups' MenuItems, `publicMenuItemJson`
  (`interface/http/menu-items/menu-item-json.ts`), so the site's own card and row drawing takes it as it is and a
  picked Cocktail keeps its slug, the anchor of its card. Any night can be written so (the service's private
  `forGuests(night)`): `GET /admin/special-nights/:id/preview` serves one, on or off, for an Admin's preview (#50; see
  "The preview", below).
- **Duplicate** adds a new night, its title marked as the copy (" (копие)", " (copy)"), the same short text, the same
  menu (its Own groups and their MenuItems under the same ids, which name them within their night; its Picks with
  their Night prices), the same switch for the regular menu (#59), and its own copy of the Banner's file
  (`PhotoStore.copy`), so deleting either night never takes the other's Banner.
- **The regular menu under the night's own (#59)** is one boolean on the night, `showsRegularMenu` in its details
  object (`SpecialNightDetails`), off unless ticked. The domain always has it; the body may leave it out (an optional
  boolean, anything else 400 on `showsRegularMenu`), and then the service decides (`SentDetails`): a `POST` without
  it is off, a `PUT` without it keeps the night's own. Why a `PUT` keeps it rather than turning it off: the admin
  panel from before #59 never sends it and saves the whole night on every change, so an old panel left open in a tab
  (or the site uploaded after the backend, for the time between) would untick the switch with every save of the night,
  and could take the night that is on to an empty menu. The admin JSON always has it. A night stored before #59 has no
  field and reads as off (`special-night-document.ts`: `?? false`), so there is no migration. The guest JSON's
  `menu.regular` is null while it is off; on, it is the regular menu as guests see it now (the domain's
  `guestMenuOf`, beside the night's own parts: every Cocktail `shownToGuests` and every Category in its Section
  (`inSections`, #60) as the public reads stand them, with their MenuItems shown by the same rule), less every Cocktail and Category the
  night picks, by id, so a picked Cocktail shows once, in the night's part, at its Night price. It is written by the
  public reads' own writers (`publicCocktailJson`, `publicCategoriesJson`), so it is exactly what
  `GET /public/cocktails` and `GET /public/categories` answer, less the picks, and live, as a Pick is.
- **The order** of the admin list is the Bulgarian title's, as `Intl.Collator('bg')` orders words (capitals or not),
  and the id's where two titles are the same (`special-night-lists.ts`).
- **Not seeded.** The site never had a Special night, so the seed has no step for them (see "The seed").
- **On (#49): one pointer, so one night at a time.** Which night is On isn't kept on any night: one document of its
  own, `{ _id: 'on', nightId }` in the `specialNightOn` collection, names the night that is (or none, `null`), behind
  the repository's port (`idOfTheNightOn`, `switchOn(id)`, `switchOff(id)`). There are no transactions (one MongoDB
  server, no replica set), and an `on` flag on each night would take two writes to swap two nights, between which a
  reader could see both on, or neither. The pointer is written whole in one call (`replaceOne`, upserted), so a swap is
  one change, and at most one night is ever on; switching off is one conditional write (`nightId` set to `null` only
  while it names that night), so a night switched on meanwhile, in another tab, stays on. A copy is off for free: it
  isn't the night the pointer names.
- **What may be On** is the domain's (`special-night-on.ts`), checked by the service before it writes:
  - *A night is on only with a menu to show* (`hasAMenu`, `refuseEmptyMenu`): a line on its menu (`menuHasALine`: a
    MenuItem of an Own group, hidden or not, or a Pick of a Cocktail or Category the regular menu has now, hidden
    there or not), or (#59) the regular menu shown under it, whatever that menu holds. A Pick of something gone doesn't
    count: a drop that failed half-way can leave a night naming it, and that is no line. With neither, switching on is
    409 `SPECIAL_NIGHT_MENU_EMPTY` (`SpecialNightMenuEmptyError`, whose words name all three ways out), and so is
    saving the night that is on with neither, in the same words (the owner's decision); a night that is off may be
    saved empty, a draft.
    Deleting a Cocktail or Category that empties the night that is on leaves it on (the drop is silent), and guests
    see its Banner and title over an empty menu.
  - *The night that is on can't be deleted* (`refuseDeletingTheNightOn`): 409 `SPECIAL_NIGHT_ON`
    (`SpecialNightOnError`), until it is switched off. It can be changed, and the change is what guests read next.
  - *Which night is on* is one rule (`isOn`: the night the On pointer names), used by the admin list's `on`, by a save
    (whether the night saved is on) and by the delete refusal above.
  - Each check and the write after it are two steps, as for a slug, with no transaction or lock to hold them together
    (one Admin is assumed), so two requests at the very same moment, from two tabs, can each pass its check before the
    other writes. A night deleted as it is switched on can leave the pointer naming a night that isn't there: the
    public read answers `null` then, as for none, and the next switch writes the pointer anew. A night switched on as
    it is saved with nothing on its menu (`edit` asked whether it was on before the switch), or saved so as it is
    switched on (`switchOn` counted the lines it had before the save), is on with an empty menu: the same outcome as a
    delete cascade that empties the night that is on, accepted above. Accepted, with the one-Admin assumption.
- **The public read** answers `null` while no night is on, 200 and not 404 or 204: the menu page asks on every load,
  a 404 would read as a wrong address, and the page reads every answer as JSON. Like every `/public` answer it is
  `no-cache`, so a switch shows on a guest's next load.
- **The menu page** (`js/main.js`: the shared part's `OC.specialNight`, the one place the night comes from, and
  `OC.nightShown`; the drawing is `[#49 special night]`'s `OC.showSpecialNight`) asks as it starts, beside its other
  reads, and keeps the regular menu's own words unseen until it knows (`data-oc-menu` on the menu: `regular` or
  `night`), so the regular menu never flashes before a night. A read that fails or takes over 10 seconds, no backend
  address, or a night the page can't draw: the regular menu, as without a night. A slow backend keeps the menu's body
  unseen up to those 10 seconds, moving nothing; should the script never get that far, the CSS shows the words after
  15 seconds. The menu's structured data (JSON-LD) stays the regular menu's during a night. A night with `regular`
  (#59, `[#59 regular menu]`) gets it under its own, after a heading «Редовно меню» / "Regular menu": copies of the
  regular menu's own sections, drawn by its own drawing, with a base-spirit filter of their own (the night waits for
  `GET /public/base-spirits` too, which the page asks for as it starts) and one chip in the category bar. It is made
  with the night, before the page changes, so a part that can't be drawn fails the whole night: the regular menu, as
  for any night that can't be drawn. A night without `regular` (an old backend) is drawn as with the switch off.
- **The preview (#50)** is the guest read of any night, on or off, for an Admin:
  `GET /admin/special-nights/:id/preview`, `SpecialNightService.previewForGuests(id)` (the night, or
  `SpecialNightNotFoundError`, through the same `forGuests`), written by the same `guestSpecialNightJson`: exactly what
  the public read would answer were that night On. It lives under `/admin`, so the guard asks for a Session (401
  `LOGIN_REQUIRED` without one): a night that is off is the Admins' alone. It only reads, so which night is On stays
  as it is. The admin panel's «Преглед» opens the menu page at `?preview=<id>` with `window.open`, not a link with
  `target="_blank"` (which implies `noopener`): only a tab opened with the panel's as its opener gets a copy of its
  `sessionStorage`, where the Session is kept (`oc-admin-token`); it then lets go of the panel's tab
  (`window.opener = null`). The menu page (`OC.specialNight`) reads the night with it, sent as the panel sends it
  (`Authorization: Bearer …`), and draws it through the same gate and drawing as the night that is On, under a bar
  that says it is a preview, the page marked `noindex`. It asks for the public read at the same time, so a slow
  backend keeps the page waiting no longer than without a preview. Without a Session, or when the read is refused
  (401), finds no night (404) or fails, or when the night can't be drawn, the page ignores `preview` and shows what
  guests see, from the public read. The answer is `no-store`, as every answer under `/admin`.

## Photos (#42, #47, #51)

An Admin uploads a Cocktail's photo, or a Special night's Banner, from the admin panel; the backend makes it ready for
the site, keeps it as a file in the database, one document per file in the `photos` collection, and serves it from
there at `/photos/<file>`. (Until #51 the files were in a folder on the backend's own disk, `PHOTOS_DIR`. They moved
so the backend can run on a host with no disk to keep: see "Moving the photos into the database" below.)
Since #45 a Signature cocktail always has its photo and a Classic never has one; a Special night
always has its Banner (#47). Each layer does its own part:

- **domain.** `Photo` (`domain/shared/photo.ts`) is a value: its file's name, its width and height, and its alt
  text. A `Cocktail` has one or none (`photo: Photo | null`), outside its details, since a photo is a file. A new
  Signature cocktail is created with it (`Cocktail.create({ details, photo })`), and an edit may bring a new one
  (`edit({ details, photo })`, how a Classic is made Signature). `setPhoto`, `changePhotoAlt` and `removePhoto` keep
  its rules: a Signature cocktail has a photo, a Classic has none (so `removePhoto` is always refused). A
  `SpecialNight` always has one, its Banner (see above).
- **application.** The `PhotoStore` port (`application/ports/photo-store.ts`): `keep(upload)` makes an upload into a
  photo and keeps it under a new name, refusing anything but a JPEG, PNG or WebP with `UnsupportedPhotoError`;
  `copy(file)` keeps a copy of a kept file under a new name (a duplicated night's Banner), and `discard(file)` removes
  one as well as it can, and never fails; `find(file)` hands over a kept file to serve. A service orders the two kinds
  of save, a file and a document, which no one save covers (they are in two collections, and a transaction across
  them would need a replica set, which a plain MongoDB server isn't): keep the new file, save the document, then discard the file it no longer uses. `PhotoFiles`
  (`application/photos/photo-files.ts`) writes that order once (`withUploadKept`, `withCopyKept`, `discardFileOf`),
  for `CocktailService` and `SpecialNightService` alike, each making its own with its own store. A Cocktail or a night never points at a missing file; if it
  refuses the photo or its save fails, the new file is discarded again; deleting a Cocktail or a night, or making a
  Cocktail Classic, discards its photo. Since discarding never fails, a saved change is always answered as saved, and
  a failed save with its own error.
- **infrastructure.** `MongoPhotoStore` (`infrastructure/mongo/mongo-photo-store.ts`) runs each upload through sharp
  (`infrastructure/photos/ready-for-the-site.ts`): judged by its own
  bytes, never its name; refused past 100 million pixels before it is decoded; turned upright as the camera was held;
  shrunk to at most the width the store is made for, never enlarged; sRGB; WebP at quality 80; and every bit of
  metadata, a phone's EXIF and GPS position included, left behind. Each file gets a random name (`<uuid>.webp`) that
  is never reused. It keeps the file as one document of the `photos` collection (`photo-file-document.ts`):
  `{ _id: "<uuid>.webp", contentType, bytes, size, createdAt }`, named by the file, so the `_id`'s own index makes
  the name unique. A file is tens of kB, far below a document's 16 MB, so it is kept whole, not in GridFS. A copy is
  a new document with the same bytes. A file it can't remove (the database refuses, or can't be reached) is logged
  and left. The width depends on where the site shows the photo, so the composition root makes two stores on the one
  collection, and the port knows nothing of widths:
  the Cocktails' at 1120 px (twice the 560 CSS pixels the site shows one at) and the Banners' at 1920 px (#46: a
  Banner spans the menu page, shown whole).
- **interface.** `readPhotoUpload` and `readDetailsUpload` (`interface/http/photos/photo-upload.ts`) read a form
  upload with multer, in memory, stopping at 10 MB (413 `PHOTO_TOO_LARGE`) and at a text field over 100 kB, the size
  a JSON body is held to (413 `BODY_TOO_LARGE`), and read the whole form even when the
  photo is in a field of another name; `PhotoUploadBody` (`photos/photo-body.ts`) then requires the file and both alt
  texts, and `CocktailUploadBody` and `SpecialNightUploadBody` those and the details (JSON text in `details`), by the
  same field names as a JSON body, so one 400 names every field that is missing. A route whose body comes either way
  (a Cocktail's, a night's change) reads it with `readJsonOrUpload`, by the schema for the way it came. `photoJson`
  (`photos/photo-json.ts`) writes a photo as both answer with it. `photosRouter` (`interface/http/photos/`) serves
  the files, Banners and Cocktails' photos alike, straight from the PhotoStore's `find` (handing over a file is no
  use case): its own Content-Type and Content-Length, and, since a name never changes content, the name as its ETag
  (a matching `If-None-Match` gets a 304), `Cache-Control: public, max-age=31536000, immutable` (a return visit
  loads every photo from the browser's own cache) and `X-Content-Type-Options: nosniff`. A name that can't be a
  photo's (`isPhotoFileName`) isn't looked for. It, a name that isn't there, and any method but GET and HEAD get the
  API's own 404.
- **outer shell.** No folder to name or check. The seed uploads the site's 13 photos
  (`src/seed/photos/`, copied from the site's `assets/img/cocktails/`), each with its Cocktail in one form upload, as
  an Admin would.

**Running it on a host.** The photos are data, and live in the database with the rest:

- The backend writes nothing to its own disk, so a host that wipes it on every deploy (or has none, as a serverless
  one) loses nothing.
- A database backup holds the photos too, and a restored database has every photo it points at.
- The photos make the database bigger, by tens of kB a photo: a few MB for the whole menu.
- Nothing was deployed before photos, so there is no migration for the documents: a database seeded before this change (with
  `imagePath` and `imageAlt`) is dropped and seeded again. Read back, such a document has no `signature`, so it is a
  Signature cocktail, and no photo, which a Signature cocktail always has: it is refused, like any document that
  breaks a rule.

**Moving the photos into the database (#51).** A backend that kept its photos in `PHOTOS_DIR` has Cocktails and
Special nights that point at files in that folder. `npm run migrate-photos -- --from <folder>` (`src/scripts/`, its
work in `src/migrations/photos-from-folder.ts`) copies each file into the `photos` collection under the same name,
so every document finds its photo at the same address. It reads `MONGODB_URI` alone (`loadMongoUri`), from the
environment or `.env`, and needs no running backend. It imports a file whose name a photo can have and whose bytes
are a JPEG, PNG or WebP, byte for byte, and skips the rest (a hidden file, a folder), saying why. A name already in the
collection is skipped, never written over, so it can be run again and a second run changes nothing. Then it checks
the database: each photo a Cocktail or a night points at that isn't there (listed with what points at it, exit code
1), and each one nothing points at (listed, left for the operator to remove).

Known limits, accepted for now:

- **Two uploads for one Cocktail (or one night) at the same instant:** the last save wins, and the other upload's file
  stays kept, used by nothing. The same one-Admin assumption as slug uniqueness.
- **A night whose Banner's file is gone** (removed by hand, or a migration that missed it) can't be duplicated: there
  is no file to copy, and the duplicate is answered 500, unexpected, and logged.
- **A file that can't be removed** (the database refuses, or can't be reached): the change is saved and answered as
  usual, and the file stays in the `photos` collection, used by nothing. The backend logs its name, so it can be
  removed by hand; `npm run migrate-photos` lists every such file.

## Admin access: where auth sits in the layers

There is one shared password and no user collection. Logging in proves you know the password; the token it gives
proves that for the next 8 hours, or until the password changes. Each layer does its own part:

- **domain: nothing.** No rule of the bar depends on who is asking: an Event is upcoming or not, whoever looks. So
  the domain never sees a password or a token, and its rules and tests are the same for every caller.
- **application: the rules.** `AdminAuthService` (`application/auth/`) holds the two use cases, `logIn(password,
  address)` and `checkSession(token)`, and decides everything about them: a session lasts 8 hours from the login,
  and ends sooner if the admin password changes; five failed logins from one address within 15 minutes of its
  first failure lock that address out until those 15 minutes are over (`FailedLoginLimit`); "now" is the Clock's.
  What it refuses, it throws as its own errors (`WrongPasswordError`, `TooManyFailedLoginsError` with the seconds
  left to wait, `InvalidSessionError`, `SessionExpiredError`), which know nothing of HTTP. It reaches the
  cryptography only through two ports: `AdminPassword` ("is this the password?", plus a fingerprint of it) and
  `SessionTokens` (write a session's expiry and password fingerprint into a signed token; read them back once the
  signature checks out).
- **infrastructure: the cryptography.** `BcryptAdminPassword` compares a password with the hash from the env config,
  and works out the hash's fingerprint. `JwtSessionTokens` signs and checks JSON Web Tokens (HS256, with
  `JWT_SECRET`). Neither decides anything.
- **interface: HTTP.** `loginRouter` checks the body's shape with zod and passes the password and the client's IP
  address to `logIn`; it marks its answer `Cache-Control: no-store`, since the token in it is as good as the
  password. `requireAdmin` takes the token out of the `Authorization: Bearer …` header and hands it to
  `checkSession`; when there is no token at all it throws the application's `InvalidSessionError` itself.
  `toHttpError` gives the application's errors their answers: 401 `WRONG_PASSWORD`, 429 `TOO_MANY_FAILED_LOGINS`
  with a `Retry-After` header (the seconds left to wait), and 401 `LOGIN_REQUIRED` for a missing, invalid or
  expired token alike, since either way the admin panel asks for the password again.
- **outer shell.** `config.ts` reads `JWT_SECRET`, `ADMIN_PASSWORD_HASH` and `TRUST_PROXY_HOPS`; the composition
  root wires the adapters into the service, and the service into the login router and the guard;
  `scripts/hash-password.ts` turns a password into the hash for the env config.

Choices worth knowing:

- **Time comes from the Clock, never from a library.** Left to itself, jsonwebtoken reads the machine's clock to
  stamp a token and to check its expiry; express-rate-limit's store reads it too and runs its own timers, with no
  way to hand it a clock. So `JwtSessionTokens` is given the Clock and hands jsonwebtoken its time, both to stamp a
  token and to check one; it checks only the signature, leaving "has this session ended?" to `checkSession`. The
  rate limit is a small class of our own that is told the time. That is what lets a test run a session, or a
  lock-out, to its end in milliseconds, by moving a `FixedClock` on.
- **A session ends on a whole second.** A JWT counts time in whole seconds, so `logIn` rounds the expiry down to
  one: the `expiresAt` an Admin is told is exactly when their token stops working, not up to a second later.
- **Changing the password ends every session.** When a staff member who knew the password leaves, whoever runs the
  backend for the bar sets a new `ADMIN_PASSWORD_HASH` and restarts it; that alone must lock them out, even if they
  kept a token. So each token carries the fingerprint of the hash it was issued under, and `checkSession` refuses a
  token whose fingerprint isn't the current one. The fingerprint is 16 characters of an HMAC keyed with the hash,
  never the hash itself or a plain digest of it, because anyone holding a token can read what it carries. (The same
  password hashed again gets a new salt, so a new hash ends sessions even then.)
- **A failed login is counted before the password is checked.** bcrypt takes a moment, on purpose. Counted
  afterwards, ten guesses sent at once would all be checked before the first failure was recorded; counted first
  (and taken back when the password is right), no more than five ever are.
- **The plain password goes nowhere.** It isn't stored: the env config holds only its bcrypt hash, and auth has no
  repository. It isn't in the token, which carries only its issue and expiry times and the hash's fingerprint
  (which can't be worked back to the hash). It isn't logged: only
  unexpected errors are, never request bodies, and a login body the parser can't read is answered with a fixed
  message, because the parser's own message quotes the body back. The tests check what can be seen from outside:
  the backend's output after logins of every kind, and the token's readable contents.
- **Admin access keeps nothing in the database.** Failed-login counts are kept in memory, and sessions only in
  their tokens. Sessions can't be ended one by one: changing `ADMIN_PASSWORD_HASH` or `JWT_SECRET` (and
  restarting) ends them all.
- **Behind a reverse proxy, `TRUST_PROXY_HOPS` says how many there are.** A hosting platform's proxy makes every
  request arrive from the proxy's own address: with `TRUST_PROXY_HOPS=0` every client would share one count, and
  anyone's wrong guesses would lock every Admin out. Set to the number of proxies really in front, it lets Express
  read the client's address from `X-Forwarded-For`. It is a count, 0 when unset, and never "trust everything":
  believing a header no proxy wrote would let a client make up its address and escape the limit.

Known limits, accepted for now:

- **The window is fixed, not sliding.** It starts at an address's first failure and lasts 15 minutes, whatever
  happens in it; then the address starts again from nothing. A sliding window would need every failure's time kept,
  for little gain against a guesser held to five tries per quarter hour.
- **A successful login doesn't wipe earlier failures.** It takes back only its own count, so an Admin who got the
  password wrong twice and then right keeps those two failures until the window ends. Wiping them would be a second
  rule for something an Admin would hardly notice.
- **Failed-login counts live in memory.** A restart forgets them, which only lets an address try again sooner, and
  they are per process: run two backend processes and each counts on its own. The backend is assumed to run as one.
- **bcrypt reads only the first 72 bytes of a password.** Two passwords that share their first 72 bytes (72
  characters of plain ASCII, fewer with accented or Cyrillic letters) are the same password to it. A shared
  password the staff write down is far shorter than that.

## A request, end to end

`GET /health`, the simplest route, passes through every layer:

1. **interface**: `cors` adds the CORS headers if the Origin is allowed; `healthRouter` matches the route.
2. **application**: the handler calls `HealthService.check()`, which pings the database through the `DatabaseProbe`
   port and reads the time from the `Clock` port.
3. **infrastructure**: `MongoDatabaseProbe` runs MongoDB's `ping`; the clock is whichever one was composed.
4. **interface** again: the handler decides the wire format (instants as ISO 8601 in UTC) and sends
   `200 {"status":"ok","time":"2026-11-21T23:30:00.000Z","timeZone":"Europe/Sofia"}`.

If anything throws on the way (here: the database can't be reached), Express 5 hands the error to the error
handler, which answers 500 in the shared error format. Handlers never catch errors just to format them. For a route
that also touches the domain, see `PUT /admin/events/:id` in the worked example above.

## Errors

Every error response, from every route, has the same JSON body:

```json
{ "code": "ROUTE_NOT_FOUND", "message": "There is no GET /no-such-route." }
```

- `code` is for programs, which branch on it, never on the message: the admin panel tells an Event deleted meanwhile
  (`EVENT_NOT_FOUND`) from a backend that has no such route (`ROUTE_NOT_FOUND`, an address set wrong), and the seed
  tells "no VenueSettings yet" (`VENUE_SETTINGS_NOT_FOUND`) from a failure. A client that only needs to know whether
  a call worked may go by the status alone, as the site does: any error leaves its part "unavailable". Every code is
  listed in the `ErrorCode` union in `src/interface/http/errors/http-error.ts`.
- `message` is for people: safe to show, never internals.
- `details` appears on validation failures found by a request's zod schema: a list of
  `{ "field": "title.en", "message": "…" }`, one entry per problem, so the admin panel can show each message next to
  its field.

| Status     | When                                                                           | Code today                      |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------- |
| 400        | a request fails validation (with `details`)                                    | `VALIDATION_FAILED`             |
| 400        | a value the domain refuses got past validation (no `details`)                  | `VALIDATION_FAILED`             |
| 400        | a JSON body that doesn't parse                                                 | `MALFORMED_JSON`                |
| 400        | an id in the path with a %-escape that doesn't decode                          | `MALFORMED_URL`                 |
| 401        | a wrong password at login                                                      | `WRONG_PASSWORD`                |
| 401        | a missing, invalid or expired token on an admin route                          | `LOGIN_REQUIRED`                |
| 404        | no such route                                                                  | `ROUTE_NOT_FOUND`               |
| 404        | no Event with that id                                                          | `EVENT_NOT_FOUND`               |
| 404        | no Category with that id                                                       | `CATEGORY_NOT_FOUND`            |
| 404        | no Cocktail with that id                                                       | `COCKTAIL_NOT_FOUND`            |
| 404        | no Special night with that id                                                  | `SPECIAL_NIGHT_NOT_FOUND`       |
| 404        | no Base spirit with that id                                                    | `BASE_SPIRIT_NOT_FOUND`         |
| 404        | no Section with that id                                                        | `SECTION_NOT_FOUND`             |
| 404        | no VenueSettings saved yet                                                     | `VENUE_SETTINGS_NOT_FOUND`      |
| 404        | a Cocktail with no photo, asked to describe or take away its photo             | `PHOTO_NOT_FOUND`               |
| 409        | a slug another Category (or another Cocktail, or another Section) already has  | `DUPLICATE_SLUG`                |
| 409        | a Signature cocktail without a photo: added or made Signature without one, or its photo taken away | `SIGNATURE_WITHOUT_PHOTO` |
| 409        | a Classic cocktail with a photo: added, changed or given one                   | `CLASSIC_WITH_PHOTO`            |
| 409        | a Classic cocktail featured                                                    | `CLASSIC_FEATURED`              |
| 409        | a Special night's Banner taken away                                            | `BANNER_REQUIRED`               |
| 409        | a Special night with no line on its menu and (#59) the regular menu not shown under it, switched on or saved while it is on | `SPECIAL_NIGHT_MENU_EMPTY` |
| 409        | the Special night that is on, deleted                                          | `SPECIAL_NIGHT_ON`              |
| 409        | a Base spirit a Cocktail is on (a Hidden one too), deleted                     | `BASE_SPIRIT_IN_USE`            |
| 409        | a Section that holds a Category (one with every item Hidden too), deleted      | `SECTION_IN_USE`                |
| 413        | a body over 100 kB, or a text field of a form upload over 100 kB               | `BODY_TOO_LARGE`                |
| 413        | a photo upload over 10 MB                                                      | `PHOTO_TOO_LARGE`               |
| 415        | a photo upload that isn't a JPEG, PNG or WebP image (judged by its bytes)      | `UNSUPPORTED_PHOTO`             |
| 400 or 415 | a body the parser can't read otherwise (e.g. 415: not UTF-8), with its status  | `UNREADABLE_BODY`               |
| 429        | too many failed logins (with `Retry-After`)                                    | `TOO_MANY_FAILED_LOGINS`        |
| 500        | anything unexpected                                                            | `INTERNAL_ERROR`                |

Each aggregate names its own unknown id (`EVENT_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `COCKTAIL_NOT_FOUND`,
`SPECIAL_NIGHT_NOT_FOUND`, `BASE_SPIRIT_NOT_FOUND`, `SECTION_NOT_FOUND`; and `VENUE_SETTINGS_NOT_FOUND` before they're first saved), so a client knows what has gone without reading the
message, and never mistakes it for a route that doesn't exist. A slug another already has is a conflict, not a bad
value: `DuplicateSlugError` is a DomainError, but `toHttpError` answers it 409 before the backstop below can answer 400.

The interface layer throws `HttpError`s, which already carry their status and body. The domain and application
layers throw their own errors, which know nothing of HTTP; `toHttpError` (`errors/to-http-error.ts`), which the
error handler calls, is the one place that translates them into an `HttpError`, along with the errors Express
throws for a request it can't read (a body the JSON parser can't parse, a route parameter that doesn't decode).
Anything it doesn't recognise is unexpected: it is logged with its stack on the server, and the client gets 500
`INTERNAL_ERROR` with a fixed message, because the cause (a driver error, a host name, a stack trace) helps an
attacker and means nothing to a guest.

Any `DomainError` is answered 400 `VALIDATION_FAILED` with the domain's own message. It is a backstop: every request
body is checked by its zod schema first, which names each field, so a DomainError only reaches HTTP when a schema
lets through a value the domain refuses. That is still the client's value, so still a 400, but without `details`,
since the domain doesn't know the request's field names (and a rule that spans several fields of an aggregate has
no one field to name). The fix is then to make the schema check it too, and the contract tests are what find it: a
test that sends the bad value and expects `details` naming its field fails until the schema checks it. (The Events
schema checks every rule its value objects do, so no Events request reaches the backstop.) One rule no schema can
check gets its `details` anyway: an item id the Category doesn't have depends on the Category as saved, and its
`UnknownMenuItemError` says which item, so `toHttpError` answers it with a detail on that item's id (`items.3.id`)
before the backstop. A Special night's menu (#48) does the same with the ids no schema can check: a group or item id
the night doesn't have (`UnknownOwnGroupError`, `UnknownOwnItemError`: `menu.ownGroups.1.id`,
`menu.ownGroups.0.items.2.id`) and a Pick of something the regular menu doesn't have (`UnknownPickError`:
`menu.picks.3.id`). So does a Cocktail's base spirit (#58): whether it is on the Admin's list depends on the list as
saved, and `UnknownBaseSpiritError` is answered with a detail on `baseSpirit`. So does a Category's Section (#60):
`UnknownSectionError`, with a detail on `section`, the answer the admin panel from before #60 always got. No new code: each is 400
`VALIDATION_FAILED`. A document in
the database that breaks a rule (edited by hand, or kept from before a rule was tightened) is not the client's
fault: its mapper rethrows the DomainError as an unexpected error, so it is logged and answered 500.

## CORS

The site calls the backend from another origin, with an `Authorization` header and with PUT and DELETE from the
admin panel, so the browser checks CORS on every call.

- Only the origins in `CORS_ORIGINS` (the site's own addresses) get `Access-Control-Allow-Origin`, and the answer to
  their preflight: methods GET, POST, PUT, DELETE; headers Authorization, Content-Type.
- Any other origin gets no CORS headers at all, so its browser won't hand the response to the page.
- `CORS_ALLOW_LOCALHOST=true` also allows `localhost` and `127.0.0.1` on any port, for development. It is off unless
  set, and `CORS_ORIGINS` refuses those addresses, so production never allows them by accident.
- `CORS_ORIGINS` accepts plain `http://` origins: if the host also serves the site without TLS, those guests'
  browsers send an `http://` Origin, and refusing it would leave them with an empty page.
- Every response carries `Vary: Origin`, allowed or not, so a shared cache never serves one origin's answer to
  another.
- Errors carry the same CORS headers as successes, so the site can read the error body. Every answer to an allowed
  origin also carries `Access-Control-Expose-Headers: Retry-After`, so the admin panel can say how long a 429 waits.

## Time: the Clock port, the bar's time zone and its hours

"Now" comes from the `Clock` port (`src/application/ports/clock.ts`): `now()` gives the current instant, nothing
else. The bar's local date and time are that instant read in `BAR_TIME_ZONE` (`src/domain/shared/bar-time-zone.ts`),
Europe/Sofia, because "tonight" and "open until 02:00" mean Sofia time wherever the server runs. The zone is a fact
about the bar, not about a clock, so the domain owns it, once. Production uses `SystemClock`, the machine's clock.
Tests use `FixedClock`, stopped at Sunday 22 November 2026, 01:30 in Sofia, so every rule that depends on the time
is checked against a known moment (which events are upcoming, when a session expires, when a rate limit resets). A
test moves it on with `advance()` to let time pass inside one running backend. Nothing in `src/` reads the
machine's clock but `SystemClock`, and no library is left to read it either (see "Admin access" above).

The bar's hours come from the `ScheduleProvider` port (`src/application/ports/schedule-provider.ts`) as a
WeeklySchedule. Together with the Clock's instant they give the current ServiceNight, which decides which Events are
upcoming. Its adapter, `VenueSettingsScheduleProvider`, returns the hours an Admin keeps in the VenueSettings, or,
before any are saved, a week with every day closed. The site's open-now line follows the
same ServiceNight rule in the browser (`OC.nightOf` in `js/main.js`): a copy kept on purpose, so the line can
change without asking the server. When the rule changes, both copies change. Both are checked against the same
cases: `tests/support/service-night-cases.ts` holds them as plain data (a moment in Sofia, written the way the site's
`?now=` override takes it, and the date of its ServiceNight), which the domain tests run, and so does the site's
week of hours (`tests/11-night.spec.js` at the repo root: the page marks the ServiceNight's weekday).

## The seed

`seed()` in `src/seed/seed.ts` fills an empty database with the site's current content, so nothing is lost in the
move and every environment starts from the real content. `npm run seed -- --backend <url>` runs it from the command
line; a program (the browser suite) imports and calls it.

- **It goes through the admin API**, logging in with the admin password and adding content the way the admin panel
  does, never writing to MongoDB. Seeded content passes the same checks as an Admin's edits, and the seed needs only
  the backend's address and the password: no database connection, and no import from the rest of the backend (its
  layers, the composition root, the env config), so it is one more client of the API. It uses Node's own `fetch`,
  and `node:fs/promises` to read the photos it uploads, and nothing from the repo root's package.
- **It refuses a database that has content**, before loading anything: each step checks whether its kind of content
  is already there, and if any is, `seed()` throws `SeedRefusedError` and the script says so and exits with 1.
- **Forced, it adds only what is missing.** With `--force` (or `force: true`) each step adds the site's content that
  isn't there yet and skips what is, and says how many it added and skipped. It never changes or deletes anything,
  so a forced run against production by mistake can't destroy what an Admin has entered, and a second run adds
  nothing twice.
- **It is a list of steps, in order** (`SeedStep`, one per kind of content, in `src/seed/steps/`). Each step decides
  what counts as already there, since only it knows what makes two of its kind the same: for an Event, the same date
  and title (the fee isn't compared, so an Admin's correction stays); for a kind with a slug, the same slug. The
  events step holds the two Events the site used to list (2026's 31 October and 7 November, so both are past). The
  venue settings step saves them if none are saved (there is one, so "already there" means saved at all); the
  categories step holds the twelve Categories of the menu (the shots, the sets and ten spirits Categories) and the
  cocktails step the thirteen cocktails, each skipping the slugs already there. Every kind of content the site keeps
  has its step, but one: Special nights (#47) are not seeded, on purpose. The site never had one to carry over; the
  bar makes its own in the admin panel. So nights are not content the seed looks for either: a database that holds
  only Special nights is not refused. Nor are Base spirits (#58): every backend adds the seven the bar starts with
  itself, as it starts ("Base spirits: the API" above), under the ids the cocktails step names (`vodka`, …), which the
  admin API, giving a new one a random id, couldn't; and an Admin's own are not the site's content to carry over. So
  a database that holds only Base spirits, the seven or more, is seeded as an empty one. The same goes for Sections
  (#60): every backend adds the three itself, under the ids the categories step names (`shots`, `sets`, `spirits`). And for
  the happy hour (#65): every backend stores the starting one itself, as it starts, built from the venue settings stored
  before it (18:00–20:00 every night at 50 % in an empty database, as the seed's venue settings used to carry), so the
  venue settings step sends no `happyHour` and the seed has no happy hour step. A database that holds only a happy hour is
  seeded as an empty one.
- **The password** is read from standard input, hidden at a terminal (`scripts/read-password.ts`, shared with
  `hash-password`), sent once to `POST /auth/login`, and neither kept nor printed.

## Tests

Tests check behaviour only through public boundaries, never internal classes, method calls or database documents,
so the code behind them can be refactored freely. Each test runs against the real composition root, or the real
domain objects. One exception is named below: documents an older backend stored, written by hand in the
stored-documents and migration tests.

- **`tests/domain/`: the domain layer.** Value objects and aggregates on their own, with no HTTP, no database and no
  clock: what each allows and what it refuses (each refusal checked by its own error class), ServiceNight across
  midnight and on closed days, and when an Event is upcoming. A moment is an argument here, never "now".
- **`tests/contract/`: the HTTP API.** The fully composed app, on a fresh database on an in-memory MongoDB and a
  fixed clock, exercised over HTTP with Supertest. These are the contract tests: what a client sends and what it
  gets back. Content a test needs is added through the admin API, as an Admin would, never written to the database.
  The photo tests also look into the `photos` collection, where the files are kept: which files are there, named as
  `GET /photos/<file>` serves them, and what one document holds. To stand in for a database that refuses to remove
  one, the backend is handed its database with the `photos` collection's `deleteOne` failing for that file
  (`withStoredPhotos().stuck`). They read what the backend logs through the logger handed to `composeApp`.
  **The exception: documents an older backend stored.** No request can store them (the admin API stores only what
  today's rules allow), so a test that needs them writes them straight into the database (`insertMany`). They are
  written out by hand in the test, never made with the backend's own mapping, so a change to that mapping can't make
  the test agree with it. `stored-cocktails.test.ts` then reads them back only over HTTP: how they are read (a
  Cocktail with no `signature`, from before #45), and that a document breaking a rule is refused.
  `stored-special-nights.test.ts` does the same for a Special night with no `showsRegularMenu`, from before #59: only
  the night's document is written in; it is switched on over HTTP, as an Admin would, and read back. The starting Base
  spirits' migration test writes its Cocktails the same way, for a database as it was before #58 (`tests/migrations/`
  below).
- **`tests/config/`: starting up.** The environment goes in; either a refusal comes out, naming every variable to
  fix, or a backend that runs. `src/main.ts` is started as a real process (under Node's own type stripping, so no
  build is needed) to check both. Each malformed value is then checked through `loadConfig` alone, because its
  `ConfigError` message is exactly what `main.ts` prints, and a process per case would be slow. What an accepted
  value does is checked
  on the running backend (the CORS tests compose the app with other origins), never by reading the `Config` that
  `loadConfig` returns: that object is internal, free to change shape.
- **`tests/scripts/`: the scripts.** Each runs as a process, the way `npm run` starts it: input goes in, and its
  output and exit code are checked (the hash `hash-password` prints is then tried on a backend). The `seed` script's
  tests check only what the command line adds (its options, its messages, its exit codes); what the seed loads,
  skips and refuses is checked once, in `tests/seed/`, since each process takes a second or more to start. The same
  goes for `migrate-photos`, whose migration is checked in `tests/migrations/`.
- **`tests/migrations/`: the photo migration**, on a fully composed backend's database made to look as it did before
  #51 (documents that point at photos whose files are in a folder): what it imports and skips, what it reports, and
  that the backend then serves each photo at its old address, byte for byte. And the starting Base spirits (#58),
  on a database as it was before #58 (Cocktails, written straight in as the stored-documents tests write them, and
  no Base spirit): a backend composed on it has the seven, serves the Cocktails unchanged, and a few backends
  starting at once add them once. The starting Sections (#60) the same way, on a database as it was before #60
  (Categories, a Special night that picks one and shows the regular menu, no Section): the three are added, and the
  Categories and the night read as before, the old keys of `GET /public/categories` included; a Category whose
  Section is gone is left off the menu; and a stored Section that breaks a rule (a slug the page now reserves, a
  description too long) keeps a backend from starting, and answers 500 on one already up. The starting HappyHour (#65)
  the same way, on a database as it was before #65 (venue settings stored with the happy hour inside them, no
  `happyHour` collection): the backend builds it from them (on, every weekday that window and percentage), answers
  `/public/venue-settings` as it did, never replaces one an Admin saved, keeps the old window as the old site's fallback
  across a save of the hours, and starts as 18:00–20:00, 50 % with no venue settings at all.
  `tests/config/startup.test.ts` checks that `main.ts` itself adds both.
- **`tests/seed/`: the seed as a program calls it**, against a backend listening on a local port
  (`startTestBackend()`). `site-content.test.ts` hands each step an admin API that answers as an empty backend
  would, and checks what the step sends against the pages; `seed-*.test.ts` checks each step end to end.
- **`tests/architecture/`: the imports.** The one test that reads source files: it holds each layer to the "May
  import" column of the table above, layers and packages alike, and keeps the seed a client of the API: it may
  import only its own files, and `node:fs/promises` to read the photos it uploads.

Helpers in `tests/support/` say what went wrong rather than only that something did, and every aggregate's tests use
them: `expectStatus(response, 201)` fails with what the backend answered instead ("expected 201, got 400
VALIDATION_FAILED: … (price: …)"); `expectValidationFailed(response, ['price'])` expects a 400 with a detail, and a
message, on each field named; and `expectRefusal(act, InvalidSlugError)` expects one rule's own DomainError and throws
anything else on as it is. `asAdmin()` gives a test a backend and an Admin's Authorization header for it.

`tests/support/global-setup.ts` starts one in-memory MongoDB per run; `createTestBackend()` gives each test its own
database on it, prepared as `main.ts` prepares the real one (`prepareDatabase`: the seven starting Base spirits and
the three starting Sections), and
drops it when the test ends; `databaseDown: true` hands the backend a database that can't be reached, unprepared. No
test touches a real database.

## TypeScript conventions

- **Imports name the `.ts` file you can see** (`import { loadConfig } from './config.ts'`). `tsc` rewrites them to
  `.js` when it builds, and Node can run the source as it is.
- **Only TypeScript that erases to plain JavaScript** (`erasableSyntaxOnly`): no `enum` (use a union of string
  literals, like `ErrorCode`), no `namespace`, and no constructor parameter properties. A class declares each
  dependency as a field and assigns it in its constructor, so what an object holds is always spelled out.
- **`import type`** for anything used only as a type (`verbatimModuleSyntax`), so nothing is loaded at runtime by
  accident.
- **A short "why" comment** wherever a choice isn't obvious from the code; no comments that repeat what the code says.
