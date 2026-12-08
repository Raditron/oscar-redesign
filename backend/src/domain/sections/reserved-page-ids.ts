// The ids the menu page gives its own parts (see #60). A Section is drawn as `<section id="<slug>">`, and its id comes
// before every card's and category's on the page, so a Section's slug must not be one of these, nor start with one of
// the prefixes (SectionSlug refuses them). The one list in the backend: js/main.js names the same in a comment, by
// hand. Change both together. tests/60-sections-menu.spec.js reads this file and checks that every id on the menu page
// is on it or comes from the data.
//
// Before you add an id or a prefix here, check that no stored Section has a slug it would take. A stored Section is
// checked as it is read, and a backend reads every Section as it starts: with such a Section stored, the backend that
// brings the new id won't start.

/** The menu page's own ids, which no Section's slug may take. */
export const RESERVED_PAGE_IDS: readonly string[] = [
  'main',
  'top',
  'menu-h',
  'special-night',
  'special-night-h',
  'cocktails',
  'sig-h2',
  'classics',
  'classics-h',
  'nx0',
  'v2-nx0-h',
  'regular-menu',
  'regular-menu-h',
  'menu-sections',
];

/** The starts of the ids the page makes up as it draws (a night's parts, the regular menu under it, Section headings). */
export const RESERVED_PAGE_ID_PREFIXES: readonly string[] = ['regular-', 'special-night-part-', 'menu-section-'];

/** Whether the page uses `id` for a part of its own: one of its ids, or one that starts like an id it makes up. */
export function isReservedPageId(id: string): boolean {
  return RESERVED_PAGE_IDS.includes(id) || RESERVED_PAGE_ID_PREFIXES.some((prefix) => id.startsWith(prefix));
}
