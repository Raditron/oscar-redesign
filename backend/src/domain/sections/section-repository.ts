import type { Slug } from '../shared/slug.ts';
import type { Section, SectionId } from './section.ts';

/**
 * The collection of every Section (#60). An interface, declared here in the domain beside its aggregate, like every
 * repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Sections: the aggregate is the unit of change.
 */
export interface SectionRepository {
  /** Every Section, in no particular order. */
  findAll(): Promise<Section[]>;
  /** The Section with that id, or undefined when there is none. */
  findById(id: SectionId): Promise<Section | undefined>;
  /** The Section that has that slug, or undefined when none does. */
  findBySlug(slug: Slug): Promise<Section | undefined>;
  /** Stores the Section as it is now: added when it is new, replaced when it isn't. The last save wins. */
  save(section: Section): Promise<void>;
  /**
   * Adds the Section unless one with its id is kept already, which is then left as it is. Two backends that start at
   * the same moment on one database both add the starting list: each succeeds, and every one of it is there once.
   */
  addIfAbsent(section: Section): Promise<void>;
  /** Removes the Section with that id; false when there was none. */
  delete(id: SectionId): Promise<boolean>;
}
