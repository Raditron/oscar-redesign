import { DomainError } from '../../domain/shared/domain-error.ts';

/**
 * Runs the way back from a document to a domain object, which goes through the domain's own factories, so a document
 * that breaks a rule (edited by hand, or kept from before a rule was tightened) is refused rather than turned into
 * an object that can't exist.
 *
 * A DomainError means "the client sent a value the rules refuse", which the HTTP layer answers with 400. Here the bad
 * value came from the database, so it is rethrown as an unexpected error: logged, and answered 500.
 */
export function restoring<T>(collection: string, id: string, restore: () => T): T {
  try {
    return restore();
  } catch (error) {
    if (error instanceof DomainError) {
      throw new Error(`The ${collection} document ${id} breaks a domain rule.`, { cause: error });
    }
    throw error;
  }
}
