// Rules about many Special nights at once, which no one night can answer: the order the admin panel lists them in.
import { byId } from '../shared/by-id.ts';
import type { SpecialNight } from './special-night.ts';

/**
 * Bulgarian as a reader of it orders words: capitals or not, "вечер" comes between "Бохо" and "Хелоуин", where the
 * letters' own codes would put every lower-case word after every capitalised one.
 */
const BULGARIAN = new Intl.Collator('bg');

/**
 * Every Special night, in the order the admin panel lists them: by their Bulgarian titles, the way the panel's reader
 * looks one up; two with the same title in the order of their ids (byId), so the list never shuffles between loads.
 */
export function inAdminListOrder(nights: readonly SpecialNight[]): SpecialNight[] {
  return [...nights].sort((a, b) => BULGARIAN.compare(a.title.bg, b.title.bg) || byId(a, b));
}
