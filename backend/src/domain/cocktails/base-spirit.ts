import { DomainError } from '../shared/domain-error.ts';

/**
 * The spirits a Cocktail can be built on, in the order of the menu's filter chips. Extendable, but by hand, in four
 * places:
 *   - here, the domain's list;
 *   - admin/admin.js, the panel's copy (BASE_SPIRITS), with the spirit's Bulgarian name;
 *   - mainmenu/index.html, a filter chip (data-base="<spirit>") with its Bulgarian name;
 *   - en/mainmenu/index.html, the same chip with its English name.
 * A spirit has no colour of its own. A new accent colour (accent-colour.ts) goes the same way: its list there,
 * admin.js's copy (ACCENT_COLOURS), and its colour token in css/styles.css (--d-<colour>).
 */
export const BASE_SPIRITS = ['vodka', 'whiskey', 'rum', 'tequila', 'gin', 'cognac', 'soju'] as const;
export type BaseSpirit = (typeof BASE_SPIRITS)[number];

/** Text that names no base spirit on the list. */
export class UnknownBaseSpiritError extends DomainError {
  override readonly name = 'UnknownBaseSpiritError';

  constructor(text: string) {
    super(`A cocktail's base spirit is one of ${BASE_SPIRITS.join(', ')}, not "${text}".`);
  }
}

/**
 * The base spirit `text` names; refuses any other text with UnknownBaseSpiritError. The type already holds the code
 * to the list; this is for text from outside it, such as a stored document read back.
 */
export function parseBaseSpirit(text: string): BaseSpirit {
  const spirit = BASE_SPIRITS.find((candidate) => candidate === text);
  if (spirit === undefined) throw new UnknownBaseSpiritError(text);
  return spirit;
}
