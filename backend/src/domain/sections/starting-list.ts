import { LocalizedText, type PlainLocalizedText } from '../shared/localized-text.ts';
import { Position } from '../shared/position.ts';
import type { Look } from './look.ts';
import { SectionDescription } from './section-description.ts';
import { SectionSlug } from './section-slug.ts';
import { Section } from './section.ts';

/**
 * The three Sections the menu had before the Admin kept the list (#60), in the menu's order, under the words every
 * Category stored before then names as its section, which are their slugs too, so `/mainmenu/#shots` and `#spirits`
 * still land. Their names are the admin panel's; the spirits' description is their old heading, with the line on how
 * much the bar pours that the page used to add on its own.
 */
const STARTING: readonly {
  readonly id: string;
  readonly name: PlainLocalizedText;
  readonly description: PlainLocalizedText | null;
  readonly look: Look;
}[] = [
  { id: 'shots', name: { bg: 'Шотове', en: 'Shots' }, description: null, look: 'list' },
  { id: 'sets', name: { bg: 'Сетове', en: 'Sets' }, description: null, look: 'list' },
  {
    id: 'spirits',
    name: { bg: 'Спиртни напитки', en: 'Spirits' },
    description: {
      bg: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.',
      en: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.',
    },
    look: 'accordion',
  },
];

/**
 * The list the bar starts from: the three above, at positions 1 to 3. A backend adds them as it starts to a database
 * that has no Section (addStartingSections), so the Categories stored before #60 are in Sections the list has, and the
 * menu shows the parts it always showed.
 */
export function theStartingList(): Section[] {
  return STARTING.map(({ id, name, description, look }, index) =>
    Section.restore({
      id,
      details: {
        slug: SectionSlug.parse(id),
        name: LocalizedText.of(name),
        description: description === null ? null : SectionDescription.of(description),
        look,
        position: Position.of(index + 1),
      },
    }),
  );
}
