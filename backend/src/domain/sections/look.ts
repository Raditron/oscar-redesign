import { DomainError } from '../shared/domain-error.ts';

/**
 * How the menu page draws a Section (#60): `list`, every Category open, its rows of name, note and price; or
 * `accordion`, one fold-out per Category, as the spirits always were.
 */
export const LOOKS = ['list', 'accordion'] as const;
export type Look = (typeof LOOKS)[number];

/** Text that names no Look. */
export class UnknownLookError extends DomainError {
  override readonly name = 'UnknownLookError';

  constructor(text: string) {
    super(`A section looks like one of these: ${LOOKS.join(', ')}; not "${text}".`);
  }
}

/** The Look `text` names; refuses any other text with UnknownLookError. For text from outside: a request, a document. */
export function parseLook(text: string): Look {
  const look = LOOKS.find((candidate) => candidate === text);
  if (look === undefined) throw new UnknownLookError(text);
  return look;
}
