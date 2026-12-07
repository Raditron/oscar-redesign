import {
  InvalidSessionError,
  SessionExpiredError,
  TooManyFailedLoginsError,
  WrongPasswordError,
} from '../../../application/auth/auth-errors.ts';
import { BaseSpiritNotFoundError } from '../../../application/base-spirits/base-spirit-errors.ts';
import { CategoryNotFoundError } from '../../../application/categories/category-errors.ts';
import { CocktailNotFoundError } from '../../../application/cocktails/cocktail-errors.ts';
import { EventNotFoundError } from '../../../application/events/event-errors.ts';
import { UnsupportedPhotoError } from '../../../application/ports/photo-store.ts';
import { SectionNotFoundError } from '../../../application/sections/section-errors.ts';
import { SpecialNightNotFoundError } from '../../../application/special-nights/special-night-errors.ts';
import { VenueSettingsNotFoundError } from '../../../application/venue-settings/venue-settings-errors.ts';
import { BaseSpiritInUseError, UnknownBaseSpiritError } from '../../../domain/base-spirits/cocktail-base-rules.ts';
import { UnknownMenuItemError } from '../../../domain/categories/category.ts';
import {
  ClassicFeaturedError,
  ClassicWithPhotoError,
  NoPhotoError,
  SignatureWithoutPhotoError,
} from '../../../domain/cocktails/cocktail.ts';
import { SectionInUseError, UnknownSectionError } from '../../../domain/sections/category-section-rules.ts';
import { DomainError } from '../../../domain/shared/domain-error.ts';
import { DuplicateSlugError } from '../../../domain/shared/duplicate-slug-error.ts';
import { UnknownOwnGroupError, UnknownOwnItemError, UnknownPickError } from '../../../domain/special-nights/special-night-menu.ts';
import { SpecialNightMenuEmptyError, SpecialNightOnError } from '../../../domain/special-nights/special-night-on.ts';
import { BannerRequiredError } from '../../../domain/special-nights/special-night.ts';
import { HttpError } from './http-error.ts';

/**
 * The HTTP answer for every error the API expects, from any layer; undefined for anything unexpected. The domain
 * and application layers raise errors that know nothing of HTTP, and this is the one place they get a status and
 * a code. Their messages are written to be shown to people, so they are passed on as they are.
 */
export function toHttpError(error: unknown): HttpError | undefined {
  if (error instanceof HttpError) return error;
  if (error instanceof WrongPasswordError) return new HttpError(401, { code: 'WRONG_PASSWORD', message: error.message });
  if (error instanceof TooManyFailedLoginsError) {
    const retryAfter = { 'Retry-After': String(error.secondsToWait) };
    return new HttpError(429, { code: 'TOO_MANY_FAILED_LOGINS', message: error.message }, retryAfter);
  }
  // One code for a missing, bad or expired token: whichever it is, the admin panel asks for the password again.
  if (error instanceof InvalidSessionError || error instanceof SessionExpiredError) {
    return new HttpError(401, { code: 'LOGIN_REQUIRED', message: error.message });
  }
  if (error instanceof EventNotFoundError) return new HttpError(404, { code: 'EVENT_NOT_FOUND', message: error.message });
  if (error instanceof VenueSettingsNotFoundError) {
    return new HttpError(404, { code: 'VENUE_SETTINGS_NOT_FOUND', message: error.message });
  }
  if (error instanceof CategoryNotFoundError) return new HttpError(404, { code: 'CATEGORY_NOT_FOUND', message: error.message });
  if (error instanceof CocktailNotFoundError) return new HttpError(404, { code: 'COCKTAIL_NOT_FOUND', message: error.message });
  if (error instanceof SpecialNightNotFoundError) {
    return new HttpError(404, { code: 'SPECIAL_NIGHT_NOT_FOUND', message: error.message });
  }
  if (error instanceof BaseSpiritNotFoundError) return new HttpError(404, { code: 'BASE_SPIRIT_NOT_FOUND', message: error.message });
  if (error instanceof SectionNotFoundError) return new HttpError(404, { code: 'SECTION_NOT_FOUND', message: error.message });
  // The upload was read, but it is the wrong kind of file: a media type the route doesn't take.
  if (error instanceof UnsupportedPhotoError) return new HttpError(415, { code: 'UNSUPPORTED_PHOTO', message: error.message });
  // DomainErrors too, so before the backstop below. There is no photo to describe or take away: what was asked for
  // isn't there, as with an unknown id.
  if (error instanceof NoPhotoError) return new HttpError(404, { code: 'PHOTO_NOT_FOUND', message: error.message });
  // A Cocktail's kind and its photo or its place in the carousel don't go together (#45). Like a duplicate slug, a
  // conflict, each with a code of its own, so the admin panel can say which: a Signature cocktail without a photo, a
  // Classic with one, a Classic featured.
  if (error instanceof SignatureWithoutPhotoError) {
    return new HttpError(409, { code: 'SIGNATURE_WITHOUT_PHOTO', message: error.message });
  }
  if (error instanceof ClassicWithPhotoError) return new HttpError(409, { code: 'CLASSIC_WITH_PHOTO', message: error.message });
  if (error instanceof ClassicFeaturedError) return new HttpError(409, { code: 'CLASSIC_FEATURED', message: error.message });
  // A DomainError too, so before the backstop: a Special night's Banner taken away (#47), a conflict with the night as
  // it is, like a Signature cocktail's photo.
  if (error instanceof BannerRequiredError) return new HttpError(409, { code: 'BANNER_REQUIRED', message: error.message });
  // DomainErrors too (#49): what may be On clashes with the nights as they are. A night with nothing on its menu, switched
  // on or saved while it is on; and the night that is on, deleted.
  if (error instanceof SpecialNightMenuEmptyError) return new HttpError(409, { code: 'SPECIAL_NIGHT_MENU_EMPTY', message: error.message });
  if (error instanceof SpecialNightOnError) return new HttpError(409, { code: 'SPECIAL_NIGHT_ON', message: error.message });
  // A DomainError too (#58): a base spirit a Cocktail is on, deleted. Like the night that is on, it clashes with what is
  // kept, a conflict, until every Cocktail on it is put on another.
  if (error instanceof BaseSpiritInUseError) return new HttpError(409, { code: 'BASE_SPIRIT_IN_USE', message: error.message });
  // The same for a Section that holds a Category (#60), deleted: its message names the Categories it holds.
  if (error instanceof SectionInUseError) return new HttpError(409, { code: 'SECTION_IN_USE', message: error.message });
  // A DomainError too, so it has to come before the backstop below, which would answer it 400: the request was
  // understood and the values are fine, but they clash with what is already kept, which is a conflict.
  if (error instanceof DuplicateSlugError) return new HttpError(409, { code: 'DUPLICATE_SLUG', message: error.message });
  // A DomainError too, but one no schema can check: whether the Category has an item depends on the Category as saved.
  // The error says which item, so it gets the detail a schema would give, on that item's id, for the admin panel.
  if (error instanceof UnknownMenuItemError) return onField({ error, field: `items.${error.index}.id` });
  // The same for a Special night's menu (#48): a group or item id the night doesn't have, and a Pick of something the
  // regular menu doesn't have (deleted meanwhile). Each says which, so the detail lands on that id.
  if (error instanceof UnknownOwnGroupError) return onField({ error, field: `menu.ownGroups.${error.group}.id` });
  if (error instanceof UnknownOwnItemError) return onField({ error, field: `menu.ownGroups.${error.group}.items.${error.item}.id` });
  if (error instanceof UnknownPickError) return onField({ error, field: `menu.picks.${error.pick}.id` });
  // And a Cocktail's base spirit (#58): whether the list has it depends on the list as kept, which the service asks.
  if (error instanceof UnknownBaseSpiritError) return onField({ error, field: 'baseSpirit' });
  // And a Category's Section (#60), by the same rule: the admin panel from before #60 gets the answer it always got.
  if (error instanceof UnknownSectionError) return onField({ error, field: 'section' });
  // A backstop. Request bodies are checked by their zod schemas first, which name each field; a DomainError only
  // gets here if a schema let through a value the domain refuses. Still the client's value, so still a 400, with
  // the domain's message but no field, since the domain doesn't know the request's field names.
  if (error instanceof DomainError) return new HttpError(400, { code: 'VALIDATION_FAILED', message: error.message });
  if (isMalformedUrl(error)) {
    return new HttpError(400, { code: 'MALFORMED_URL', message: 'The address has a %-escape that does not decode.' });
  }
  if (isUnreadableBody(error)) return unreadableBody(error);
  return undefined;
}

/** A refusal no schema could see, answered as a schema would answer it: 400 with a detail on the field it names. */
function onField({ error, field }: { readonly error: Error; readonly field: string }): HttpError {
  return new HttpError(400, { code: 'VALIDATION_FAILED', message: error.message, details: [{ field, message: error.message }] });
}

/**
 * What Express's router throws when a route parameter (an Event's id in /admin/events/:id, say) holds a %-escape
 * that doesn't decode, such as %E0%A4%A: a URIError it has marked with status 400. Its message, which quotes the
 * parameter, is never passed on.
 */
function isMalformedUrl(error: unknown): boolean {
  return error instanceof URIError && 'status' in error && error.status === 400;
}

/**
 * What Express's JSON body parser throws when the client sent a body it can't read: an error carrying a 4xx
 * status and a `type`. (Its errors with a 5xx status are the server's own problem, so they stay unexpected.)
 */
interface UnreadableBodyError {
  readonly status: number;
  readonly type: string;
}

function isUnreadableBody(error: unknown): error is UnreadableBodyError {
  return (
    error instanceof Error &&
    'type' in error &&
    typeof error.type === 'string' &&
    'status' in error &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}

// The parser's own messages are never passed on: a JSON syntax error quotes the body back, and a login body holds
// the password.
function unreadableBody(error: UnreadableBodyError): HttpError {
  switch (error.type) {
    case 'entity.parse.failed':
      return new HttpError(400, { code: 'MALFORMED_JSON', message: 'The request body is not valid JSON.' });
    case 'entity.too.large':
      return new HttpError(413, { code: 'BODY_TOO_LARGE', message: 'The request body is too large.' });
    default: // e.g. a character set other than UTF-8, or a compression it doesn't know
      return new HttpError(error.status, { code: 'UNREADABLE_BODY', message: 'The request body could not be read.' });
  }
}
