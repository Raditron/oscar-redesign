import { Cocktail, type CocktailDetails } from '../../domain/cocktails/cocktail.ts';
import { inMenuOrder, shownToGuests } from '../../domain/cocktails/cocktail-lists.ts';
import type { CocktailRepository } from '../../domain/cocktails/cocktail-repository.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import { CocktailNotFoundError } from './cocktail-errors.ts';

/**
 * The use cases for Cocktails, one method each. A service orchestrates: it loads and saves through the
 * CocktailRepository and leaves every rule to the domain: the Cocktail refuses a blank name, cocktail-lists.ts
 * orders them and picks the ones guests see, and "no two share a slug" is asked of the repository here, since it is
 * about all the Cocktails at once.
 */
export class CocktailService {
  private readonly cocktails: CocktailRepository;

  constructor(cocktails: CocktailRepository) {
    this.cocktails = cocktails;
  }

  /** What guests see: the Cocktails that aren't hidden, in the bar's order. */
  async listForGuests(): Promise<Cocktail[]> {
    return shownToGuests(await this.cocktails.findAll());
  }

  /** What the admin panel lists: every Cocktail, hidden ones included, in the bar's order. */
  async listForAdmin(): Promise<Cocktail[]> {
    return inMenuOrder(await this.cocktails.findAll());
  }

  /** Throws DuplicateSlugError when another Cocktail has the slug. */
  async add(details: CocktailDetails): Promise<Cocktail> {
    const cocktail = Cocktail.create(details);
    await this.refuseSlugOfAnother(cocktail);
    await this.cocktails.save(cocktail);
    return cocktail;
  }

  /** Throws CocktailNotFoundError when there is no Cocktail with that id, DuplicateSlugError when another has the slug. */
  async edit(id: string, details: CocktailDetails): Promise<Cocktail> {
    const cocktail = await this.cocktails.findById(id);
    if (cocktail === undefined) throw new CocktailNotFoundError();
    cocktail.edit(details);
    await this.refuseSlugOfAnother(cocktail);
    await this.cocktails.save(cocktail);
    return cocktail;
  }

  /** Throws CocktailNotFoundError when there is no Cocktail with that id. */
  async delete(id: string): Promise<void> {
    if (!(await this.cocktails.delete(id))) throw new CocktailNotFoundError();
  }

  /** Nothing is saved before this passes, so a refused Cocktail leaves the stored one as it was. */
  private async refuseSlugOfAnother(cocktail: Cocktail): Promise<void> {
    refuseSlugHeldByAnother(await this.cocktails.findBySlug(cocktail.slug), cocktail.id);
  }
}
