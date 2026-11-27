import { DomainError } from '../shared/domain-error.ts';

/** Text that isn't an email address. */
export class InvalidEmailAddressError extends DomainError {
  override readonly name = 'InvalidEmailAddressError';

  constructor(text: string) {
    super(`An email address is written name@domain, e.g. "events@oscarclubsofia.com", not "${text}".`);
  }
}

/** A name, one @, and a domain with at least one dot in it: no spaces anywhere. */
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

/** An email address guests can write to, such as the events email: "events@oscarclubsofia.com". */
export class EmailAddress {
  private readonly text: string;

  private constructor(text: string) {
    this.text = text;
  }

  /** Refuses with InvalidEmailAddressError text that isn't a name, an @ and a domain, with no spaces. */
  static parse(text: string): EmailAddress {
    if (!EMAIL.test(text)) throw new InvalidEmailAddressError(text);
    return new EmailAddress(text);
  }

  toString(): string {
    return this.text;
  }
}
