import type { PickRef } from '../../domain/special-nights/special-night-menu.ts';
import type { SpecialNightRepository } from '../../domain/special-nights/special-night-repository.ts';

/**
 * Takes a Cocktail or a Category deleted from the regular menu off every Special night that picked it, so no night
 * points at something gone (#46). The step the Cocktails' and the Categories' deletes share, run after their own
 * delete, in the same request; and run again when a delete finds the thing gone already, so that the same delete,
 * asked again, finishes a drop that failed part-way.
 *
 * Each night is loaded, changed through its own `dropPick` and saved whole, never patched in the database behind its
 * back. The nights are few, so all are loaded and the rule "has it picked it?" stays in the night itself (dropPick).
 *
 * There are no transactions here (one MongoDB server, no replica set), so the delete and these saves are separate
 * steps, in that order, and what that costs is accepted:
 * - A night whose save fails is passed over, and every other night is still tried; then the failures are thrown
 *   together, as one AggregateError, which the HTTP layer answers 500 and logs. The thing is gone by then and that
 *   night still names it: the Guest menu passes over such a Pick (guestMenuOf), a save of the night that still names
 *   it is refused (refuseUnknownPicks), and the same delete asked again drops it.
 * - A save of a night by an Admin between this step's load and its save of that night is lost: the night is saved
 *   whole, as it was loaded, less the Pick. And a night saved at the very moment of the delete may still name the
 *   thing, as above. Both need a delete from the regular menu while that night is being saved, and show on reload.
 */
export async function dropFromEveryNight({ nights, picked }: {
  readonly nights: SpecialNightRepository;
  /** The Cocktail or Category deleted. */
  readonly picked: PickRef;
}): Promise<void> {
  const failures: unknown[] = [];
  for (const night of await nights.findAll()) {
    if (!night.dropPick(picked)) continue;
    try {
      await nights.save(night);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length === 0) return;
  const what = `The ${picked.kind} ${picked.id} is deleted`;
  throw new AggregateError(failures, `${what}, but ${failures.length} Special night(s) that picked it could not be saved without it.`);
}
