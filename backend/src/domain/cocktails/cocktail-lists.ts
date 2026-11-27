// Rules about the Cocktails as a whole, which no one Cocktail can answer: the order they stand in, and which of them
// guests see. Plain functions beside the aggregate, like event-lists.ts: the application service only loads the
// Cocktails and hands them in.
import { byId } from '../shared/by-id.ts';
import { Position } from '../shared/position.ts';
import type { Cocktail } from './cocktail.ts';

/**
 * Every Cocktail in the bar's order, the one the menu and the home page carousel share: by position. Cocktails that
 * share a position are put in the order of their ids: an order that means nothing, but is the same on every load.
 */
export function inMenuOrder(cocktails: readonly Cocktail[]): Cocktail[] {
  return [...cocktails].sort((a, b) => Position.compare(a.position, b.position) || byId(a, b));
}

/** What guests see: the Cocktails that aren't hidden, in the bar's order. */
export function shownToGuests(cocktails: readonly Cocktail[]): Cocktail[] {
  return inMenuOrder(cocktails).filter((cocktail) => !cocktail.hidden);
}
