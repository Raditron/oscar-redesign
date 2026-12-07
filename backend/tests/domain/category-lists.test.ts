// Seam: the domain layer, without HTTP or a database. The menu's Categories stand in its Sections (#60): every Section
// in the Admin's order, each with its Categories by position. A Section with none is still there, empty, for the page
// to hide. A Category in a Section that is gone (saved into it the moment it was deleted) is left off the menu rather
// than breaking it, and comes last in the admin panel's list.
import { describe, expect, it } from 'vitest';
import { inMenuOrder, inSections } from '../../src/domain/categories/category-lists.ts';
import { Category } from '../../src/domain/categories/category.ts';
import { SectionSlug } from '../../src/domain/sections/section-slug.ts';
import { Section } from '../../src/domain/sections/section.ts';
import { theStartingList } from '../../src/domain/sections/starting-list.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Position } from '../../src/domain/shared/position.ts';
import { Slug } from '../../src/domain/shared/slug.ts';

const text = (both: string) => LocalizedText.of({ bg: both, en: both });

/** A Category with the slug given, in `section`, at `position`, with no items. */
const category = (slug: string, section: string, position: number) =>
  Category.create({ slug: Slug.parse(slug), section, name: text(slug), servingSize: null, position: Position.of(position), items: [] });

/** Nuts, a Section an Admin added, fourth: after the spirits. */
const nuts = Section.restore({
  id: 'the-nuts',
  details: { slug: SectionSlug.parse('nuts'), name: text('Nuts'), description: null, look: 'list', position: Position.of(4) },
});

const slugsOf = (categories: readonly Category[]) => categories.map((one) => one.slug.toString());

describe('inSections', () => {
  it('gives every Section in its order, each with its Categories by position, and a Section with none, empty', () => {
    const sections = [...theStartingList(), nuts];
    const categories = [category('gin', 'spirits', 2), category('cashews', 'the-nuts', 1), category('vodka', 'spirits', 1), category('shots', 'shots', 1)];

    const grouped = inSections({ sections, categories });

    expect(grouped.map(({ section, categories: held }) => [section.id, slugsOf(held)])).toEqual([
      ['shots', ['shots']],
      ['sets', []],
      ['spirits', ['vodka', 'gin']],
      ['the-nuts', ['cashews']],
    ]);
  });

  it('leaves out a Category in a Section that is gone', () => {
    const grouped = inSections({ sections: theStartingList(), categories: [category('gin', 'spirits', 1), category('cashews', 'gone', 1)] });

    expect(grouped.flatMap(({ categories: held }) => slugsOf(held))).toEqual(['gin']);
  });
});

describe('inMenuOrder', () => {
  it('puts the Categories by their Sections’ order, then by position; those in a Section that is gone last', () => {
    const sections = [...theStartingList(), nuts];
    const categories = [category('stray', 'gone', 1), category('gin', 'spirits', 2), category('cashews', 'the-nuts', 1), category('vodka', 'spirits', 1), category('sets', 'sets', 1)];

    expect(slugsOf(inMenuOrder({ sections, categories }))).toEqual(['sets', 'vodka', 'gin', 'cashews', 'stray']);
  });
});
