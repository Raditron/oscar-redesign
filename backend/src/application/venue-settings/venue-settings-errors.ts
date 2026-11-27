// What the VenueSettings use cases refuse, and why. Like every application error, it knows nothing of HTTP: the
// interface layer (toHttpError) gives it its status and code.

/** The VenueSettings have never been saved: the backend makes none up. */
export class VenueSettingsNotFoundError extends Error {
  override readonly name = 'VenueSettingsNotFoundError';

  constructor() {
    super("The bar's hours, happy hour and contacts have not been saved yet.");
  }
}
