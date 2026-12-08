import { byId } from './by-id.ts';
import { Position } from './position.ts';

/**
 * A list the Admin keeps in the bar's order (the Base spirits, the Sections, the Categories in a Section), as the menu
 * page and the admin panel show it: by position. Those that share a position are put in the order of their ids: an
 * order that means nothing, but is the same on every load.
 *
 * A plain function, not a method of each: it is a rule about the whole list, which no one of them can answer.
 */
export function inListOrder<Listed extends { readonly id: string; readonly position: Position }>(
  list: readonly Listed[],
): Listed[] {
  return [...list].sort((a, b) => Position.compare(a.position, b.position) || byId(a, b));
}
