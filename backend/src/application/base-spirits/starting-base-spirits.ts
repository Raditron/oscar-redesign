import type { BaseSpiritRepository } from '../../domain/base-spirits/base-spirit-repository.ts';
import { theStartingList } from '../../domain/base-spirits/starting-list.ts';

/**
 * Adds the list the bar starts from (theStartingList) when there is no Base spirit at all; with any, changes nothing, so
 * a base an Admin deleted stays gone. Run once as a backend starts (composition-root.ts's prepareDatabase). Why, and
 * what it costs: ARCHITECTURE.md, "Base spirits: the API".
 */
export async function addStartingBaseSpirits(baseSpirits: BaseSpiritRepository): Promise<void> {
  if ((await baseSpirits.findAll()).length > 0) return;
  // two backends starting at once both get here: addIfAbsent keeps each one once
  for (const spirit of theStartingList()) await baseSpirits.addIfAbsent(spirit);
}
