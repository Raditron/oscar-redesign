import type { SpecialNight } from './special-night.ts';

/**
 * The collection of every Special night, and which one is On. An interface, declared here in the domain beside its
 * aggregate, like every repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Special nights, never parts of one: the aggregate is the unit of change.
 *
 * Which night is On (#49) is not part of any night: it is one pointer, apart from them all, that names the night that is
 * (or none). So switching from one night to another is one write of that pointer, and no reader can ever see two nights
 * On, or none in between. Nothing else is written with it, and there are no transactions: a night deleted at the very
 * moment it is switched on can leave the pointer naming a night that isn't there, which a reader takes as none On.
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
  /** The id the On pointer names, or null when no night is On. It may name a night deleted since (see above). */
  idOfTheNightOn(): Promise<string | null>;
  /** Makes the night with that id the one that is On, in place of any other, in one write. */
  switchOn(id: string): Promise<void>;
  /** Makes no night On, if the night with that id is the one that is, in one write; otherwise changes nothing. */
  switchOff(id: string): Promise<void>;
}
