import type { BaseSpirit, BaseSpiritId } from './base-spirit.ts';

/**
 * The collection of every Base spirit (#58). An interface, declared here in the domain beside its aggregate, like every
 * repository: how they are kept (MongoDB today) is infrastructure's business.
 *
 * It loads and saves whole Base spirits: the aggregate is the unit of change.
 */
export interface BaseSpiritRepository {
  /** Every Base spirit, in no particular order. */
  findAll(): Promise<BaseSpirit[]>;
  /** The Base spirit with that id, or undefined when there is none. */
  findById(id: BaseSpiritId): Promise<BaseSpirit | undefined>;
  /** Stores the Base spirit as it is now: added when it is new, replaced when it isn't. The last save wins. */
  save(spirit: BaseSpirit): Promise<void>;
  /**
   * Adds the Base spirit unless one with its id is kept already, which is then left as it is. Two backends that start
   * at the same moment on one database both add the starting list: each succeeds, and every one of it is there once.
   */
  addIfAbsent(spirit: BaseSpirit): Promise<void>;
  /** Removes the Base spirit with that id; false when there was none. */
  delete(id: BaseSpiritId): Promise<boolean>;
}
