// What the section use cases refuse, and why. Like every application error, it knows nothing of HTTP: the interface
// layer (toHttpError) gives it its status and code.

/** An Admin asked for a Section that doesn't exist: never added, or deleted since. */
export class SectionNotFoundError extends Error {
  override readonly name = 'SectionNotFoundError';

  constructor() {
    super('There is no such section. It may have been deleted.');
  }
}
