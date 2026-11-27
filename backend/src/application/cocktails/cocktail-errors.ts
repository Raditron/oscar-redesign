// What the cocktail use cases refuse, and why. Like every application error, it knows nothing of HTTP: the interface
// layer (toHttpError) gives it its status and code.

/** An Admin asked for a Cocktail that doesn't exist: never added, or deleted since. */
export class CocktailNotFoundError extends Error {
  override readonly name = 'CocktailNotFoundError';

  constructor() {
    super('There is no such cocktail. It may have been deleted.');
  }
}
