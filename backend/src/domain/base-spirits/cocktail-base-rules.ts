// A Cocktail and its Base spirit (#58): the bar's rules about the two aggregates at once. A Cocktail names its base by
// id and the list is the Admin's, so neither aggregate can answer them alone: they are plain functions, given what each
// needs of the other, which the application services load and hand in.
import { DomainError } from '../shared/domain-error.ts';
import type { BaseSpiritId } from './base-spirit.ts';

/** A Cocktail on a base spirit the list doesn't have: never there, or deleted meanwhile. */
export class UnknownBaseSpiritError extends DomainError {
  override readonly name = 'UnknownBaseSpiritError';

  constructor(baseSpirit: BaseSpiritId) {
    super(`There is no base spirit ${baseSpirit}. It may have been deleted meanwhile: pick one on the list.`);
  }
}

/** A base spirit a Cocktail is on, asked to be deleted: the menu's filter would lose the Cocktail. */
export class BaseSpiritInUseError extends DomainError {
  override readonly name = 'BaseSpiritInUseError';

  constructor() {
    super('A cocktail is on this base spirit: put every cocktail on it on another one before deleting it.');
  }
}

/**
 * Refuses, with UnknownBaseSpiritError, a Cocktail on a base spirit the list doesn't have. Asked as a Cocktail is
 * added or changed, never as one is read: a Cocktail stored before the list was kept, or one saved on a base at the
 * moment it was deleted, still loads, and shows on the menu under "all" only.
 */
export function refuseUnknownBaseSpirit({ baseSpirit, baseSpirits }: {
  readonly baseSpirit: BaseSpiritId;
  readonly baseSpirits: readonly { readonly id: BaseSpiritId }[];
}): void {
  if (!baseSpirits.some((spirit) => spirit.id === baseSpirit)) throw new UnknownBaseSpiritError(baseSpirit);
}

/**
 * Refuses, with BaseSpiritInUseError, to delete the base spirit `id` while any Cocktail is on it, a hidden one too:
 * every Cocktail, hidden or not, is handed in.
 */
export function refuseDeletingInUse({ id, cocktails }: {
  readonly id: BaseSpiritId;
  readonly cocktails: readonly { readonly baseSpirit: BaseSpiritId }[];
}): void {
  if (cocktails.some((cocktail) => cocktail.baseSpirit === id)) throw new BaseSpiritInUseError();
}
