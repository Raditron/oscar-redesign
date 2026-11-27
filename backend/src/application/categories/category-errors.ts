// What the category use cases refuse, and why. Like every application error, it knows nothing of HTTP: the interface
// layer (toHttpError) gives it its status and code.

/** An Admin asked for a Category that doesn't exist: never added, or deleted since. */
export class CategoryNotFoundError extends Error {
  override readonly name = 'CategoryNotFoundError';

  constructor() {
    super('There is no such category. It may have been deleted.');
  }
}
