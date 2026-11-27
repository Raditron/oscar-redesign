import { DomainError } from '../shared/domain-error.ts';

/** Text that isn't a phone number in international form. */
export class InvalidPhoneNumberError extends DomainError {
  override readonly name = 'InvalidPhoneNumberError';

  constructor(text: string) {
    super(`A phone number starts with + and the country code, then its digits (e.g. "+359 899 666 633"), not "${text}".`);
  }
}

/** A +, then groups of digits with single spaces between them; the country code, which never starts with 0, comes first. */
const INTERNATIONAL = /^\+[1-9]\d*(?: \d+)*$/;
/** International numbers have at most 15 digits, country code included; fewer than 7 can't be a number someone dials. */
const MIN_DIGITS = 7;
const MAX_DIGITS = 15;

/**
 * A phone number guests can call, in international form, written the way the site shows it: "+359 899 666 633".
 *
 * Why the country code is required: many guests are visitors with foreign phones, and the site turns the number
 * into a `tel:` link (the digits after the +), which dials the bar from anywhere only in international form. How the
 * digits are grouped is kept as written, since that is how guests read it.
 */
export class PhoneNumber {
  private readonly text: string;

  private constructor(text: string) {
    this.text = text;
  }

  /** Refuses with InvalidPhoneNumberError anything that isn't +, the country code and the number's digits. */
  static parse(text: string): PhoneNumber {
    const digits = text.replaceAll(/\D/g, '').length;
    if (!INTERNATIONAL.test(text) || digits < MIN_DIGITS || digits > MAX_DIGITS) throw new InvalidPhoneNumberError(text);
    return new PhoneNumber(text);
  }

  /** As written: "+359 899 666 633". */
  toString(): string {
    return this.text;
  }
}
