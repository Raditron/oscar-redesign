// Seam: the domain layer, without HTTP or a database. A Section is one part of the menu that holds Categories, from a
// list the Admin keeps (#60): a Slug (its anchor on the menu page), a name in both languages, an optional description,
// a Look (List or Accordion) and a Position. The bar starts from three: shots, sets and spirits, under the ids every
// Category stored before #60 names. A Category is in a Section on the list, and a Section that holds one can't be
// deleted.
import { describe, expect, it } from 'vitest';
import {
  refuseDeletingInUse,
  refuseUnknownSection,
  SectionInUseError,
  UnknownSectionError,
} from '../../src/domain/sections/category-section-rules.ts';
import { parseLook, UnknownLookError } from '../../src/domain/sections/look.ts';
import { RESERVED_PAGE_ID_PREFIXES, RESERVED_PAGE_IDS } from '../../src/domain/sections/reserved-page-ids.ts';
import { DescriptionTooLongError, SectionDescription } from '../../src/domain/sections/section-description.ts';
import { ReservedSlugError, SectionSlug } from '../../src/domain/sections/section-slug.ts';
import { Section, type SectionDetails } from '../../src/domain/sections/section.ts';
import { theStartingList } from '../../src/domain/sections/starting-list.ts';
import { inListOrder } from '../../src/domain/shared/list-order.ts';
import { BlankTextError, LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { InvalidSlugError } from '../../src/domain/shared/slug.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

/** Nuts, the Section the owner asked for (#60): a List, with a description, fourth. */
const nuts = (changes: Partial<SectionDetails> = {}): SectionDetails => ({
  slug: SectionSlug.parse('nuts'),
  name: LocalizedText.of({ bg: 'Ядки', en: 'Nuts' }),
  description: SectionDescription.of({ bg: 'Към питието.', en: 'With your drink.' }),
  look: 'list',
  position: Position.of(4),
  ...changes,
});

/** What a Section says about itself, as plain values. */
const seen = (section: Section) => ({
  slug: section.slug.toString(),
  name: section.name.toPlain(),
  description: section.description?.toPlain() ?? null,
  look: section.look,
  position: section.position.value,
});

const seenWithId = (section: Section) => ({ id: section.id, ...seen(section) });

describe('Section', () => {
  it('when created, keeps its slug, name, description, look and position, with an id of its own', () => {
    const one = Section.create(nuts());
    const another = Section.create(nuts());

    expect(seen(one)).toEqual({
      slug: 'nuts',
      name: { bg: 'Ядки', en: 'Nuts' },
      description: { bg: 'Към питието.', en: 'With your drink.' },
      look: 'list',
      position: 4,
    });
    expect(one.id).toEqual(expect.any(String));
    expect(one.id).not.toBe(another.id);
  });

  it('may have no description', () => {
    expect(Section.create(nuts({ description: null })).description).toBeNull();
  });

  it('when edited, takes everything new (a rename, a new description, another look, a move) and stays the same Section', () => {
    const section = Section.create(nuts());
    const id = section.id;

    section.edit(
      nuts({
        slug: SectionSlug.parse('snacks'),
        name: LocalizedText.of({ bg: 'Мезета', en: 'Snacks' }),
        description: null,
        look: 'accordion',
        position: Position.of(1),
      }),
    );

    expect(section.id).toBe(id);
    expect(seen(section)).toEqual({ slug: 'snacks', name: { bg: 'Мезета', en: 'Snacks' }, description: null, look: 'accordion', position: 1 });
  });

  it('when loaded back, keeps the id it has', () => {
    const section = Section.restore({ id: 'spirits', details: nuts() });

    expect([section.id, section.name.en]).toEqual(['spirits', 'Nuts']);
  });
});

describe('SectionDescription, the line under a Section’s heading', () => {
  const long = (length: number) => 'а'.repeat(length);

  it('may hold 300 characters in each language', () => {
    const description = SectionDescription.of({ bg: long(300), en: 'x'.repeat(300) });

    expect(description.toPlain()).toEqual({ bg: long(300), en: 'x'.repeat(300) });
  });

  it.each([
    ['in Bulgarian', { bg: long(301), en: 'Nuts.' }],
    ['in English', { bg: 'Ядки.', en: 'x'.repeat(301) }],
  ])('is refused with more than 300 characters %s', (_case, texts) => {
    expectRefusal(() => SectionDescription.of(texts), DescriptionTooLongError);
  });

  it('is a text in both languages, neither blank, with no spaces at either end', () => {
    expect(SectionDescription.of({ bg: ` ${long(300)} `, en: 'Nuts.' }).bg).toBe(long(300));
    expectRefusal(() => SectionDescription.of({ bg: 'Към питието.', en: '  ' }), BlankTextError);
  });
});

describe('SectionSlug, a Section’s id on the menu page', () => {
  it.each(['shots', 'sets', 'spirits', 'nuts', 'menu', 'regular', 'special', 'cocktail', 'menu-section'])('may be %s', (slug) => {
    expect(SectionSlug.parse(slug).toString()).toBe(slug);
  });

  it.each([
    ...RESERVED_PAGE_IDS.map((id) => [`the page's own id ${id}`, id]),
    ['an id the page gives a Special night’s part', 'special-night-part-1'],
    ['an id the page gives the regular menu under a night', 'regular-shots'],
    ['an id the page gives a Section’s heading', 'menu-section-2-h'],
  ])('is refused when it is %s', (_case, slug) => {
    expectRefusal(() => SectionSlug.parse(slug), ReservedSlugError);
  });

  it('is refused when it is not a Slug at all', () => {
    expectRefusal(() => SectionSlug.parse('Nuts'), InvalidSlugError);
  });

  it('is a Slug, so it equals another with the same text, as every Slug does', () => {
    expect(SectionSlug.parse('nuts').equals(SectionSlug.parse('nuts'))).toBe(true);
    expect(SectionSlug.parse('nuts').equals(SectionSlug.parse('snacks'))).toBe(false);
  });
});

describe('inListOrder', () => {
  /** A Section with that id, as its slug and name too, at that position. */
  const at = ({ id, position }: { id: string; position: number }) =>
    Section.restore({ id, details: nuts({ slug: SectionSlug.parse(id), name: LocalizedText.of({ bg: id, en: id }), position: Position.of(position) }) });
  const idsOf = (sections: readonly Section[]) => sections.map((section) => section.id);

  it('puts the Sections by position, the lowest first', () => {
    const sections = [at({ id: 'spirits', position: 3 }), at({ id: 'shots', position: 1 }), at({ id: 'sets', position: 2 })];

    expect(idsOf(inListOrder(sections))).toEqual(['shots', 'sets', 'spirits']);
  });

  it('puts those that share a position in the order of their ids, the same on every load', () => {
    expect(idsOf(inListOrder([at({ id: 'c', position: 1 }), at({ id: 'a', position: 1 }), at({ id: 'b', position: 1 })]))).toEqual(['a', 'b', 'c']);
  });
});

describe('theStartingList', () => {
  it('is the three Sections the menu always had, under the ids stored Categories name, the spirits described as their heading and pour line read', () => {
    expect(theStartingList().map(seenWithId)).toEqual([
      { id: 'shots', slug: 'shots', name: { bg: 'Шотове', en: 'Shots' }, description: null, look: 'list', position: 1 },
      { id: 'sets', slug: 'sets', name: { bg: 'Сетове', en: 'Sets' }, description: null, look: 'list', position: 2 },
      {
        id: 'spirits',
        slug: 'spirits',
        name: { bg: 'Спиртни напитки', en: 'Spirits' },
        description: { bg: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.', en: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.' },
        look: 'accordion',
        position: 3,
      },
    ]);
  });
});

describe('a Category and its Section', () => {
  const list = theStartingList();

  it('lets a Category be in a Section on the list', () => {
    refuseUnknownSection({ section: 'spirits', sections: list });
  });

  it.each([
    ['a Section the list does not have', 'nuts'],
    ['the id in capitals', 'Shots'],
    ['the name, not the id', 'Шотове'],
    ['the cocktails, which are not a Section of Categories', 'cocktails'],
  ])('refuses %s', (_case, section) => {
    expectRefusal(() => refuseUnknownSection({ section, sections: list }), UnknownSectionError);
  });

  it('refuses to delete a Section that holds a Category, naming the Categories it holds', () => {
    const categories = [
      { section: 'shots', name: LocalizedText.of({ bg: 'Шотове', en: 'Shots' }) },
      { section: 'spirits', name: LocalizedText.of({ bg: 'Уиски', en: 'Whisky' }) },
      { section: 'spirits', name: LocalizedText.of({ bg: 'Джин', en: 'Gin' }) },
    ];

    expectRefusal(() => refuseDeletingInUse({ id: 'spirits', categories }), SectionInUseError);
    expect(() => refuseDeletingInUse({ id: 'spirits', categories })).toThrow(/Whisky.*Gin/);
  });

  it('lets one that holds no Category be deleted', () => {
    refuseDeletingInUse({ id: 'sets', categories: [{ section: 'shots', name: LocalizedText.of({ bg: 'Шотове', en: 'Shots' }) }] });
  });
});

describe('the reserved page ids', () => {
  it('are the ids the menu page gives its own parts, written out here from #60 (tests/60-sections-menu.spec.js checks the page against them)', () => {
    expect([...RESERVED_PAGE_IDS].sort()).toEqual(
      ['main', 'top', 'menu-h', 'special-night', 'special-night-h', 'cocktails', 'sig-h2', 'classics', 'classics-h', 'nx0', 'v2-nx0-h', 'regular-menu', 'regular-menu-h', 'menu-sections'].sort(),
    );
    expect([...RESERVED_PAGE_ID_PREFIXES].sort()).toEqual(['menu-section-', 'regular-', 'special-night-part-']);
  });
});

describe('parseLook', () => {
  it.each(['list', 'accordion'])('knows %s', (text) => {
    expect(parseLook(text)).toBe(text);
  });

  it.each([
    ['a look in capitals', 'List'],
    ['a look in Bulgarian', 'списък'],
    ['a look there is none of', 'cards'],
    ['nothing', ''],
  ])('refuses %s', (_case, text) => {
    expectRefusal(() => parseLook(text), UnknownLookError);
  });
});
