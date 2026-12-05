import { LocalizedText } from '../shared/localized-text.ts';
import { Position } from '../shared/position.ts';
import { BaseSpirit } from './base-spirit.ts';

/**
 * The seven base spirits the menu's filter had before the Admin kept the list (#58), in the order of its chips, under
 * the keys every Cocktail stored before then names as its base.
 */
const STARTING = [
  { id: 'vodka', bg: 'Водка', en: 'Vodka' },
  { id: 'whiskey', bg: 'Уиски', en: 'Whiskey' },
  { id: 'rum', bg: 'Ром', en: 'Rum' },
  { id: 'tequila', bg: 'Текила', en: 'Tequila' },
  { id: 'gin', bg: 'Джин', en: 'Gin' },
  { id: 'cognac', bg: 'Коняк', en: 'Cognac' },
  { id: 'soju', bg: 'Соджу', en: 'Soju' },
] as const;

/**
 * The list the bar starts from: the seven above, at positions 1 to 7. A backend adds them as it starts to a database
 * that has no Base spirit (addStartingBaseSpirits), so the Cocktails stored before #58 are on bases the list has, and
 * the menu shows the chips it always showed.
 */
export function theStartingList(): BaseSpirit[] {
  return STARTING.map(({ id, bg, en }, index) =>
    BaseSpirit.restore({ id, details: { name: LocalizedText.of({ bg, en }), position: Position.of(index + 1) } }),
  );
}
