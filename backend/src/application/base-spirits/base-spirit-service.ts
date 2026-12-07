import { BaseSpirit, type BaseSpiritDetails, type BaseSpiritId } from '../../domain/base-spirits/base-spirit.ts';
import type { BaseSpiritRepository } from '../../domain/base-spirits/base-spirit-repository.ts';
import { refuseDeletingInUse } from '../../domain/base-spirits/cocktail-base-rules.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { inListOrder } from '../../domain/shared/list-order.ts';
import { BaseSpiritNotFoundError } from './base-spirit-errors.ts';

/** What the service is built from: where the Base spirits are kept, and the Cocktails that are built on them. */
export interface BaseSpiritServiceParts {
  readonly baseSpirits: BaseSpiritRepository;
  /** Every Cocktail, hidden ones too: a base spirit one of them is on can't be deleted. */
  readonly cocktails: CocktailRepository;
}

/**
 * The use cases for Base spirits (#58), one method each. A service orchestrates: it loads and saves through the
 * BaseSpiritRepository and leaves every rule to the domain: inListOrder (shared/list-order.ts) orders them, and
 * cocktail-base-rules.ts refuses to delete one a Cocktail is on, given the Cocktails it loads.
 */
export class BaseSpiritService {
  private readonly baseSpirits: BaseSpiritRepository;
  private readonly cocktails: CocktailRepository;

  constructor({ baseSpirits, cocktails }: BaseSpiritServiceParts) {
    this.baseSpirits = baseSpirits;
    this.cocktails = cocktails;
  }

  /** What guests and the admin panel both see: every Base spirit, in the bar's order. */
  async list(): Promise<BaseSpirit[]> {
    return inListOrder(await this.baseSpirits.findAll());
  }

  async add(details: BaseSpiritDetails): Promise<BaseSpirit> {
    const spirit = BaseSpirit.create(details);
    await this.baseSpirits.save(spirit);
    return spirit;
  }

  /** A rename, a move in the list, or both. Throws BaseSpiritNotFoundError when there is no Base spirit with that id. */
  async edit({ id, details }: { readonly id: BaseSpiritId; readonly details: BaseSpiritDetails }): Promise<BaseSpirit> {
    const spirit = await this.found(id);
    spirit.edit(details);
    await this.baseSpirits.save(spirit);
    return spirit;
  }

  /**
   * Throws BaseSpiritNotFoundError when there is no Base spirit with that id, and BaseSpiritInUseError while any
   * Cocktail, hidden or not, is on it. The check and the delete are two steps, with no lock: why that is accepted is in
   * ARCHITECTURE.md, "Base spirits: the API".
   */
  async delete(id: BaseSpiritId): Promise<void> {
    await this.found(id);
    refuseDeletingInUse({ id, cocktails: await this.cocktails.findAll() });
    if (!(await this.baseSpirits.delete(id))) throw new BaseSpiritNotFoundError();
  }

  /** The Base spirit with that id. Throws BaseSpiritNotFoundError when there is none. */
  private async found(id: BaseSpiritId): Promise<BaseSpirit> {
    const spirit = await this.baseSpirits.findById(id);
    if (spirit === undefined) throw new BaseSpiritNotFoundError();
    return spirit;
  }
}
