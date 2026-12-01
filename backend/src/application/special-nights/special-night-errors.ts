// What the Special night use cases refuse, and why. Like every application error, it knows nothing of HTTP: the
// interface layer (toHttpError) gives it its status and code.

/** An Admin asked for a Special night that doesn't exist: never added, or deleted since. */
export class SpecialNightNotFoundError extends Error {
  override readonly name = 'SpecialNightNotFoundError';

  constructor() {
    super('There is no such special night. It may have been deleted.');
  }
}
