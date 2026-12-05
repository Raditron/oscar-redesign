// What the base spirit use cases refuse, and why. Like every application error, it knows nothing of HTTP: the interface
// layer (toHttpError) gives it its status and code.

/** An Admin asked for a Base spirit that doesn't exist: never added, or deleted since. */
export class BaseSpiritNotFoundError extends Error {
  override readonly name = 'BaseSpiritNotFoundError';

  constructor() {
    super('There is no such base spirit. It may have been deleted.');
  }
}
