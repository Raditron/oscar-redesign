import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { EmailAddress } from './email-address.ts';
import type { InstagramHandle } from './instagram-handle.ts';
import type { PhoneNumber } from './phone-number.ts';
import type { WebLink } from './web-link.ts';

/** An address the site couldn't cut into its street, postcode and city. */
export class InvalidAddressError extends DomainError {
  override readonly name = 'InvalidAddressError';

  constructor(text: string) {
    super(`An address is written "<street>, <postcode> <city>", e.g. "15 Slavyanska St, 1000 Sofia", not "${text}".`);
  }
}

/**
 * One language's address, written "<street>, <postcode> <city>", trimmed. The site cuts it at its last ", " and reads
 * a postcode that starts with a figure, then the city (js/main.js, [#39 venue]); the admin panel checks it the same
 * way. Refuses with InvalidAddressError an address it couldn't cut so.
 */
export function addressLine(text: string): string {
  const address = text.trim();
  const cut = address.lastIndexOf(', ');
  if (cut <= 0 || !/^\d\S*\s+\S/.test(address.slice(cut + 2))) throw new InvalidAddressError(address);
  return address;
}

/** What an Admin says about the Contacts. */
export interface ContactsDetails {
  readonly reservationPhone: PhoneNumber;
  /** The bar's own email, for anything that isn't an event: "oscarclub.sf@gmail.com". */
  readonly generalEmail: EmailAddress;
  readonly eventsEmail: EmailAddress;
  readonly eventsPhone: PhoneNumber;
  /**
   * The street address, in both languages, each written "<street>, <postcode> <city>" (see addressLine):
   * "ул. „Славянска“ 15, 1000 София" / "15 Slavyanska St, 1000 Sofia".
   */
  readonly address: LocalizedText;
  /** The link to the bar's directions, behind every "Directions" button: a Google Maps link. */
  readonly mapsUrl: WebLink;
  readonly instagramHandle: InstagramHandle;
  /** The bar's Facebook page: "https://www.facebook.com/OscarClub.sf". */
  readonly facebookUrl: WebLink;
}

/**
 * How guests reach the bar: the reservation phone, the general email, the events email and phone, the address in
 * both languages with the link to its directions, the Instagram handle and the Facebook page. Every place on the site
 * that shows one of them reads it from here.
 *
 * Like an Event, its rules live in its parts: each is a value object that has already refused what it can't be. The
 * address is the one rule kept here: a LocalizedText takes any text, and the address must be one the site can cut.
 */
export class Contacts {
  private readonly _reservationPhone: PhoneNumber;
  private readonly _generalEmail: EmailAddress;
  private readonly _eventsEmail: EmailAddress;
  private readonly _eventsPhone: PhoneNumber;
  private readonly _address: LocalizedText;
  private readonly _mapsUrl: WebLink;
  private readonly _instagramHandle: InstagramHandle;
  private readonly _facebookUrl: WebLink;

  private constructor(details: ContactsDetails) {
    this._reservationPhone = details.reservationPhone;
    this._generalEmail = details.generalEmail;
    this._eventsEmail = details.eventsEmail;
    this._eventsPhone = details.eventsPhone;
    this._address = details.address;
    this._mapsUrl = details.mapsUrl;
    this._instagramHandle = details.instagramHandle;
    this._facebookUrl = details.facebookUrl;
  }

  /** Refuses with InvalidAddressError an address, in either language, not written "<street>, <postcode> <city>". */
  static of(details: ContactsDetails): Contacts {
    addressLine(details.address.bg);
    addressLine(details.address.en);
    return new Contacts(details);
  }

  get reservationPhone(): PhoneNumber {
    return this._reservationPhone;
  }

  get generalEmail(): EmailAddress {
    return this._generalEmail;
  }

  get eventsEmail(): EmailAddress {
    return this._eventsEmail;
  }

  get eventsPhone(): PhoneNumber {
    return this._eventsPhone;
  }

  get address(): LocalizedText {
    return this._address;
  }

  get mapsUrl(): WebLink {
    return this._mapsUrl;
  }

  get instagramHandle(): InstagramHandle {
    return this._instagramHandle;
  }

  get facebookUrl(): WebLink {
    return this._facebookUrl;
  }
}
