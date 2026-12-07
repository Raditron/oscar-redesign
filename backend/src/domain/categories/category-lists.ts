// Rules about the Categories as a whole, which no one Category can answer: the order they stand in, and how they
// stand in the menu's Sections. Plain functions beside the aggregate, like event-lists.ts: the application service
// only loads the Categories and the Sections and hands them in.
import type { Section } from '../sections/section.ts';
import { byId } from '../shared/by-id.ts';
import { inListOrder } from '../shared/list-order.ts';
import { Position } from '../shared/position.ts';
import type { Category } from './category.ts';

/** The Categories and the Sections they stand in, every one of each, as the repositories load them. */
export interface CategoriesAndSections {
  readonly sections: readonly Section[];
  readonly categories: readonly Category[];
}

/** A Section, and the Categories it holds in their order. */
export interface SectionWithCategories {
  readonly section: Section;
  readonly categories: readonly Category[];
}

/** Within one Section: by position, then by id, an order that means nothing but is the same on every load. */
const withinASection = (a: Category, b: Category): number => Position.compare(a.position, b.position) || byId(a, b);

/**
 * Every Category in the menu's order, as the admin panel lists them: the Sections in the Admin's order, and within a
 * Section by position. A Category in a Section that is gone comes last, so the admin panel still shows it.
 */
export function inMenuOrder({ sections, categories }: CategoriesAndSections): Category[] {
  const places = new Map(inListOrder(sections).map((section, place) => [section.id, place]));
  const placeOf = (category: Category) => places.get(category.section) ?? places.size;
  const bySectionId = (a: Category, b: Category) => (a.section === b.section ? 0 : a.section < b.section ? -1 : 1);
  return [...categories].sort((a, b) => placeOf(a) - placeOf(b) || bySectionId(a, b) || withinASection(a, b));
}

/**
 * Every Section in the Admin's order, each with its Categories in order: what the menu shows. A Section with none is
 * there all the same, empty. A Category in a Section that is gone (saved into it at the moment it was deleted) is left
 * out, so the menu still shows the rest.
 */
export function inSections({ sections, categories }: CategoriesAndSections): SectionWithCategories[] {
  const ordered = [...categories].sort(withinASection);
  return inListOrder(sections).map((section) => ({
    section,
    categories: ordered.filter((category) => category.section === section.id),
  }));
}
