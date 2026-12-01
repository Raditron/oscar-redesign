// What may be On (#49): the bar's rules about the one Special night guests see now. Which night that is isn't kept on
// any night but in one pointer of its own (SpecialNightRepository), so these are plain functions, given the night and
// what they need besides: the regular menu as it is now, or the id the pointer names.
import { DomainError } from '../shared/domain-error.ts';
import { onTheRegularMenu, type RegularMenuIds } from './special-night-menu.ts';
import type { SpecialNight } from './special-night.ts';

/**
 * A night with no line on its menu, switched on, or the night that is On saved with none. Guests would see a Banner and
 * a title over nothing, so a night is On only with something on its menu (#46). Whether by switching on or by saving,
 * it is told in the same words.
 */
export class EmptyMenuError extends DomainError {
  override readonly name = 'EmptyMenuError';

  constructor() {
    super('A special night that is on needs something on its menu: a line of its own, or a cocktail or a category picked from the regular menu.');
  }
}

/** The night that is On, asked to be deleted: guests are reading it now. */
export class SpecialNightOnError extends DomainError {
  override readonly name = 'SpecialNightOnError';

  constructor() {
    super('This special night is on: switch it off before deleting it.');
  }
}

/**
 * Whether the night's menu has a line (#46): a MenuItem of an Own group, hidden or not, or a Pick of a Cocktail or a
 * Category the regular menu has, hidden there or not. A Pick of something gone doesn't count: deleting it drops it from
 * every night, but a drop that failed half-way can leave a night naming it (drop-picks.ts), and that is no line.
 */
export function menuHasALine({ night, ...regular }: { readonly night: SpecialNight } & RegularMenuIds): boolean {
  return night.ownGroups.some((group) => group.items.length > 0) || night.picks.some(onTheRegularMenu(regular));
}

/** Refuses, with EmptyMenuError, a night to be On whose menu has no line (menuHasALine). */
export function refuseEmptyMenu(given: { readonly night: SpecialNight } & RegularMenuIds): void {
  if (!menuHasALine(given)) throw new EmptyMenuError();
}

/**
 * Refuses, with SpecialNightOnError, to delete the night that is On: `idOn` is the id the On pointer names, or null
 * when none is. Another night, or one that is off, may go.
 */
export function refuseDeletingTheNightOn({ night, idOn }: { readonly night: SpecialNight; readonly idOn: string | null }): void {
  if (night.id === idOn) throw new SpecialNightOnError();
}
