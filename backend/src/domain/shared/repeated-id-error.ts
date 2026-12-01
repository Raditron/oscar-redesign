import { DomainError } from './domain-error.ts';

/**
 * The same id listed twice in a list that holds each of its parts once: a Category's MenuItems, a Special night's Own
 * groups, an Own group's MenuItems, a night's Picks (named by kind and id). Each list refuses it with an error of its
 * own, which says what was listed twice.
 */
export abstract class RepeatedIdError extends DomainError {
  /** Which one it is: the place of its second listing in the list given, from 0, so a client can point at it. */
  readonly index: number;

  protected constructor(message: string, index: number) {
    super(message);
    this.index = index;
  }
}

/**
 * Refuses an id given twice in `ids`, with the refusal `repeated` makes of its second listing: each is listed once. A
 * null id is a new one, never the same as another. The rule every list kept by its ids is held to, written once; each
 * list exports its own use of it, so a request schema can ask it too.
 */
export function refuseRepeatedIds({ ids, repeated }: {
  readonly ids: readonly (string | null)[];
  readonly repeated: (id: string, index: number) => RepeatedIdError;
}): void {
  const seen = new Set<string>();
  ids.forEach((id, index) => {
    if (id === null) return;
    if (seen.has(id)) throw repeated(id, index);
    seen.add(id);
  });
}
