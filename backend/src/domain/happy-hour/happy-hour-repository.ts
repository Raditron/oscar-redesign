import type { HappyHour } from './happy-hour.ts';

/**
 * The one HappyHour there is, or none before the first save. An interface, declared here in the domain beside its
 * aggregate, like every repository: how it is kept (MongoDB today) is infrastructure's business.
 *
 * There is no id and no list: a singleton is found, and a save replaces it whole.
 */
export interface HappyHourRepository {
  /** The HappyHour as last saved, or undefined when none is kept yet. */
  find(): Promise<HappyHour | undefined>;
  /** Stores it as it is now, taking the place of the one before: the last save wins. */
  save(happyHour: HappyHour): Promise<void>;
  /**
   * Stores it unless one is kept already, which is then left as it is. Two backends that start at the same moment can
   * both find none and both add the starting one: this keeps the first, and an Admin's save is never overwritten.
   */
  addIfAbsent(happyHour: HappyHour): Promise<void>;
}
