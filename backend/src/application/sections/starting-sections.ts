import type { SectionRepository } from '../../domain/sections/section-repository.ts';
import { theStartingList } from '../../domain/sections/starting-list.ts';

/**
 * Adds the list the bar starts from (theStartingList: shots, sets, spirits) when there is no Section at all; with any,
 * changes nothing, so a Section an Admin deleted stays gone, as a Base spirit does. Run once as a backend starts
 * (composition-root.ts's prepareDatabase), as addStartingBaseSpirits is. Why, and what it costs: ARCHITECTURE.md,
 * "Sections: the API".
 */
export async function addStartingSections(sections: SectionRepository): Promise<void> {
  if ((await sections.findAll()).length > 0) return;
  // two backends starting at once both get here: addIfAbsent keeps each one once
  for (const section of theStartingList()) await sections.addIfAbsent(section);
}
