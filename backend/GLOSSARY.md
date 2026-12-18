# Oscar Club

The bar's changing content: what it serves, when it's open, what's on, and how to reach it. Guests read it on the
public site; the bar's staff keep it current in the admin panel. These words mean the same thing in the code, the
tests and the issues.

## Time

**ServiceNight**:
The bar's night, named by the date it opens on. A moment belongs to the ServiceNight of its own date, except a
moment after midnight and before the previous day's closing time, which still belongs to the previous date's.
_Avoid_: business day, day, night (on its own)

**WeeklySchedule**:
The bar's hours for the week: one DayHours for each of the seven weekdays.
_Avoid_: opening hours (the guests' phrase, not the model's), timetable, working hours

**DayHours**:
One weekday's hours: either closed, or an opening time and a closing time, where the closing time may be after
midnight.
_Avoid_: shift, slot

**HappyHour**:
When and how much the bar discounts its drinks: an on/off switch for the whole of it, a HappyHourWindow for each
weekday's night (or none), one main percentage from 1 to 100, an optional short note in both languages, and Discount
overrides for categories and single drinks. There is exactly one, kept apart from the VenueSettings, and it is replaced
whole by every save. It answers the percentage for a drink (drink's override, else its category's, else the main one).
_Avoid_: promo, offer, discount (on its own)

**HappyHourWindow**:
The hours of one night's happy hour: a start and an end, written on the weekday of its evening. It is read the way a
night's hours are: a time from 12:00 on is that evening, a time before 12:00 is after midnight, and it must start before
it ends on that reading, so 23:00–01:00 and 00:30–01:30 are windows and 10:00–12:00 is not. It need not sit inside the
bar's hours: the site shows only the part that does.
_Avoid_: happy hour (for one night's hours; that is the whole HappyHour), slot, period

**Discount override**:
A whole percentage from 0 to 100 that a HappyHour holds for one category (`signature`, `classic`, or a Category's id) or
for one drink (a Cocktail's id or a MenuItem's id), instead of the percentage above it: a drink falls back to its
category's, a category to the main one. 0 is not "no discount to show" but "left out": the drink or category is not in
the happy hour. One whose category or drink has been deleted is dropped.
_Avoid_: exception, special price, rule

## Values

**LocalizedText**:
A piece of text in both of the site's languages, Bulgarian and English, neither of them blank.
_Avoid_: translation, i18n string, bilingual text

**Money**:
An amount in euro, counted in whole cents and never negative.
_Avoid_: price (a price is one use of Money), amount, leva

**Unconfirmed price**:
A MenuItem price the bar hasn't confirmed yet. Guests see "—" in its place, never a guess.
_Avoid_: missing price, null price, TBC, zero price

## Menu

**Section**:
A part of the menu that holds Categories, one of a list the Admin keeps (#60; «Раздел» in the admin panel): its Slug,
its name in both languages ("Спиртни напитки" / "Spirits"), an optional description (both languages or neither, plain
text, at most 300 characters each), its Look and its Position. The menu page draws each one after the cocktails, in the
Admin's order, under its name, its description under that. Every backend starts with three (shots, sets, spirits); the
Admin renames, describes, reorders and deletes them, and adds others ("Ядки" / "Nuts"). One that holds a Category, a
Category with every MenuItem Hidden too, can't be deleted.
_Avoid_: menu category, type, kind, group

**Look**:
How the menu page draws a Section, which the Admin picks: List (every Category open, rows of name, note and price) or
Accordion (one fold-out per Category, as the spirits are).
_Avoid_: layout, style, template, display

**Category**:
A named group of MenuItems within one Section, in the bar's chosen order, with an optional serving size. It names its
Section by its id, so a Section renamed or moved shows at once on every Category in it.
_Avoid_: group, list, menu section

**Serving size**:
The pour a Category's prices refer to (or an Own group's, on a Special night), written the way the bar writes it in
each language, e.g. "50 ml", or "0,5 l" in Bulgarian and "0.5 l" in English.
_Avoid_: portion, volume (volume belongs to a Cocktail)

**MenuItem**:
One line of a Category, or of a Special night's Own group: a name, an optional note, and a price that may be
unconfirmed. It exists only inside the Category or Own group that holds it.
_Avoid_: product, drink, entry

**Cocktail**:
One of the bar's cocktails, with a name, ingredients, base spirit, volume and price: a Signature cocktail or a Classic
cocktail.
_Avoid_: drink, recipe, "a signature" for a Signature cocktail in prose (code names may shorten it: `signature`,
`SignatureWithoutPhotoError`, `SIGNATURE_WITHOUT_PHOTO`)

**Signature cocktail**:
A Cocktail of Oscar's own, shown on the menu as a card with its photo and accent colour, and the one kind that can be
featured, with its slogan and description. It always has a photo.
_Avoid_: authored, house cocktail, featured cocktail (featured is one Signature cocktail can be)

**Classic cocktail**:
A Cocktail every bar has (a Negroni, a Daiquiri), shown on the menu as one row of the classics list: "Negroni · 120
ml", its ingredients and its price. It has no photo, slogan, description or accent colour, and is never featured.
_Avoid_: standard, regular, simple cocktail

**Volume**:
How much a Cocktail holds, in whole millilitres: 280.
_Avoid_: size, serving size (that belongs to a Category), ml (on its own)

**Photo**:
What an Admin uploads for the site to show, kept by the backend as a file in its database (the `photos` collection,
#51): the file's name ("3f2a9c….webp"), its width and height in pixels, and its alt text. A Signature cocktail always has one, which can be
replaced but never taken away; a Classic cocktail has none. A Special night's Banner is one too.
_Avoid_: image, picture, image path (the site's own images before #42)

**Alt text**:
What a Photo shows, in both languages, for guests who can't see it: "Tarator: водка, Скинос, лимон, битер". It
belongs to the Photo: with no photo there is none.
_Avoid_: caption, description (that is the carousel's line), image alt

**Base spirit**:
The spirit a Cocktail is built on, one of a list the Admin keeps (#58): its name in both languages ("Водка" /
"Vodka") and its Position. Guests filter the cocktails by it: the menu has a chip for each one a Cocktail is on. Every
backend starts with seven (vodka, whiskey, rum, tequila, gin, cognac, soju); the Admin renames, reorders and deletes
them, and adds others. One a Cocktail is on, a Hidden one too, can't be deleted.
_Avoid_: alcohol, type, category

**Accent colour**:
The drink colour from the site's design that a Signature cocktail is shown in, one of a fixed set.
_Avoid_: theme, tint

**Featured**:
Said of a Signature cocktail that appears in the home page carousel, with the slogan and description it carries
for it. A Classic cocktail never is.
_Avoid_: highlighted, promoted, pinned

**Slug**:
The short name a Category, a Cocktail or a Section goes by in the site's addresses, the menu's anchors and the links to
them: "irish", "tarator", "spirits". No two Categories share one, no two Cocktails, and no two Sections; a Section and a
Category may (the starting Section "shots" holds the Category "shots"). A Section's is never one of the menu page's own
ids ("cocktails", "classics", …).
_Avoid_: id (that is its identity, which never changes), key, handle

**Position**:
Where a Category stands among the Categories of its Section, a Cocktail among the Cocktails of its kind (the
Signature ones, or the Classic ones), a Base spirit among the Base spirits (the order of the menu's chips), or a
Section among the Sections (the menu's order after the cocktails): the bar's chosen order, counted from 1.
_Avoid_: order, index, rank, sort order

**Hidden**:
Said of a MenuItem or Cocktail that stays in the admin panel but is left off the public site, e.g. while it's out
of stock.
_Avoid_: disabled, inactive, deleted, archived

## Special nights

**Special night**:
A themed night the bar runs, such as Halloween, New Year's Eve or a guest bartender: a title, an optional short
text, a Banner, a menu of its own, and whether it Shows the regular menu under that menu. An Admin makes as many as
they like and keeps them until they delete them, to switch them On again another time. While one is On, its Banner and
menu replace the regular menu on the menu page (which comes back under the night's own when the night Shows the
regular menu). Its menu may be empty while it is being prepared, but it can't be switched On until it has something to
show: a line (a MenuItem of an Own group, Hidden or not, or a Pick of something the regular menu still has, Hidden there
or not), or the regular menu shown under it. It is not an Event.
_Avoid_: event (that is the dated gig list), theme night, party, promotion

**On**:
Said of the one Special night guests see now: while it is On, the menu page shows its Banner, title, short text and
Guest menu in place of the regular menu (or above it, when the night Shows the regular menu). Only an Admin switches
a night on and off, by hand; nothing is scheduled. At most one is on at a time: switching on another switches the
first off in the same one change, so guests never see both, or neither. A night is On only with a line on its menu or
the regular menu shown under it (and stays on if the regular menu loses what it picked, its menu then empty); the one
that is On can be changed, the change shown at once, but not saved with neither, nor deleted until it is switched off.
_Avoid_: active, live, enabled, published, current

**Banner**:
A Special night's Photo, the same for both languages, shown whole under the menu page's header while the night is On.
A Special night always has one, which can be replaced but never taken away; a copy of the night gets a copy of it, a
file of its own.
_Avoid_: header, cover, hero (that is the home page's), poster

**Own group**:
A group of lines a Special night's menu has of its own, shaped like a Category: a name in both languages, an
optional Serving size, and MenuItems in the Admin's order (a name, an optional note, a price that may be unconfirmed,
Hidden or not), kept by the same rules as a Category's. It belongs to its night alone, and so do its MenuItems; a copy
of the night gets the same ones.
_Avoid_: custom category, section (that is the regular menu's), group (on its own)

**Pick**:
A Cocktail or a whole Category of the regular menu that a Special night's menu names by its id and shows as it is
there, live: a change there shows on the night, one Hidden there is left out on the night too (as are a picked
Category's Hidden MenuItems), and one deleted there is dropped from every night that picked it. A night picks each one
once, in the Admin's order.
_Avoid_: selection, reference, link, copy (a Pick is never a copy)

**Night price**:
A price a picked Cocktail may carry on one Special night, as Money (so never below zero): guests see it in place of the
Cocktail's own price, with nothing struck through; without one, they see the Cocktail's own. A picked Category never
has one: it always shows its own prices.
_Avoid_: special price, discount, override, event price

**Guest menu**:
A Special night's menu as Guests see it: its Own groups, then the picked Signature cocktails, the picked Classic
cocktails and the picked Categories, always in that order, each part in the Admin's order; then, when the night Shows
the regular menu, the regular menu under it. Picks show as the regular menu has them now, a Cocktail at its Night price
when it has one. What Guests wouldn't see is left out: anything Hidden, and an Own group or picked Category with no
MenuItem left to show.
_Avoid_: public menu, night menu (on its own), special menu

**Shows the regular menu**:
Said of a Special night whose Guest menu ends with the regular menu, as Guests see it now, less every Cocktail and
Category the night picks, so a picked Cocktail shows once, in the night's part, at its Night price. A switch an Admin
ticks on the night; it is off unless ticked, a copy of the night keeps it, and a night kept from before there was one
reads as off. It is live, as a Pick is: a change to the regular menu shows under the night at once. A night that Shows
the regular menu may be On with no line of its own.
_Avoid_: full menu, fallback menu, include everything, regular mode

**Preview**:
A Special night, On or not, shown to an Admin on the menu page exactly as Guests would see it were it On, under a line
that says Guests don't see it. Only an Admin with a Session sees one; it only reads, so which night is On stays as it
is. Without a Session the menu page shows what Guests see.
_Avoid_: draft, test mode, staging, demo

## Events

**Event**:
Something on at the bar, such as a DJ, on a date in Sofia, with a title and an entry fee or free entry.
_Avoid_: gig, party, DJ night (the site's wording, not the model's)

**Upcoming**:
Said of an Event whose date is on or after the date of the current ServiceNight.
_Avoid_: future, active, current

**Entry fee**:
What a guest pays to get into an Event, as Money. An Event without one has free entry; an entry fee of 0 € is still
an entry fee, kept as the bar wrote it, and is not the same as free entry.
_Avoid_: cover, ticket price, door fee

## Venue

**VenueSettings**:
The bar's own details that the site shows: its WeeklySchedule and Contacts. There is exactly one. (Its happy hour is
the HappyHour's since #65.)
_Avoid_: settings (on its own), config, bar info

**Contacts**:
How guests reach the bar: the reservation phone, the general email, the events email and phone, the address in both
languages with the link to its directions on Google Maps, the Instagram handle and the Facebook page.
_Avoid_: contact info, details

## People

**Guest**:
Anyone reading the public site. Guests are always anonymous.
_Avoid_: user, visitor, customer

**Admin**:
A member of the bar's staff logged in to the admin panel with the one shared password.
_Avoid_: user, editor, owner (ambiguous: the bar's owner, or the developer who owns this project)

**Session**:
What logging in gives an Admin: 8 hours in which the admin panel may change the content, carried by a token the
panel sends with every admin request. A new admin password ends every Session started before it.
_Avoid_: login (that is the act of getting a session), account
