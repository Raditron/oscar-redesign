// Rules about the Base spirits as a whole, which no one Base spirit can answer: the order they stand in. A plain
// function beside the aggregate, like category-lists.ts: the application service only loads them and hands them in.
import { byId } from '../shared/by-id.ts';
import { Position } from '../shared/position.ts';
import type { BaseSpirit } from './base-spirit.ts';

/**
 * Every Base spirit in the bar's order, the menu's filter chips' and the admin panel's alike: by position. Those that
 * share a position are put in the order of their ids: an order that means nothing, but is the same on every load.
 */
export function inListOrder(spirits: readonly BaseSpirit[]): BaseSpirit[] {
  return [...spirits].sort((a, b) => Position.compare(a.position, b.position) || byId(a, b));
}
