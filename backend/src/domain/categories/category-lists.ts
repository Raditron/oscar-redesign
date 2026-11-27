// Rules about the Categories as a whole, which no one Category can answer: the order they stand in, and how they
// are grouped into the menu's Sections. Plain functions beside the aggregate, like event-lists.ts: the application
// service only loads the Categories and hands them in.
import { byId } from '../shared/by-id.ts';
import { Position } from '../shared/position.ts';
import type { Category } from './category.ts';
import { SECTIONS, type Section } from './section.ts';

/**
 * Every Category in the menu's order: the Sections in the order the menu shows them, and within a Section by
 * position. Categories that share a position are put in the order of their ids: an order that means nothing, but is
 * the same on every load.
 */
export function inMenuOrder(categories: readonly Category[]): Category[] {
  return [...categories].sort(
    (a, b) =>
      SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || Position.compare(a.position, b.position) || byId(a, b),
  );
}

/** The Categories of each Section, each Section's in order. Every Section is there, empty when it has no Categories. */
export function groupedBySection(categories: readonly Category[]): Record<Section, Category[]> {
  const sections: Record<Section, Category[]> = { shots: [], sets: [], spirits: [] };
  for (const category of inMenuOrder(categories)) sections[category.section].push(category);
  return sections;
}
