import type { SpecialNight } from './special-night.ts';

/**
 * The collection of every Special night. An interface, declared here in the domain beside its aggregate, like every
 * repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Special nights, never parts of one: the aggregate is the unit of change.
 */
export interface SpecialNightRepository {
  /** Every Special night, in no particular order. */
  findAll(): Promise<SpecialNight[]>;
  /** The Special night with that id, or undefined when there is none. */
  findById(id: string): Promise<SpecialNight | undefined>;
  /** Stores the Special night as it is now: added when it is new, replaced when it isn't. The last save wins. */
  save(night: SpecialNight): Promise<void>;
  /** Removes the Special night with that id; false when there was none. */
  delete(id: string): Promise<boolean>;
}
