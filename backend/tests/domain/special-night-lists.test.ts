// Seam: the domain layer, without HTTP or a database. The admin panel lists the Special nights by their Bulgarian
// title, as a reader of Bulgarian would look one up; two with the same title stand in the order of their ids, so the
// list never shuffles between loads.
import { describe, expect, it } from 'vitest';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Photo } from '../../src/domain/shared/photo.ts';
import { inAdminListOrder } from '../../src/domain/special-nights/special-night-lists.ts';
import { SpecialNight } from '../../src/domain/special-nights/special-night.ts';

const BANNER = Photo.of({ file: 'banner.webp', width: 1920, height: 640, alt: LocalizedText.of({ bg: 'Банер', en: 'Banner' }) });

/** A Special night with that id, titled `bg` in Bulgarian. */
const night = (id: string, bg: string) =>
  SpecialNight.restore({
    id,
    details: { title: LocalizedText.of({ bg, en: `${bg} (en)` }), shortText: null },
    menu: { ownGroups: [], picks: [] },
    banner: BANNER,
  });

const titles = (nights: readonly SpecialNight[]) => nights.map((n) => `${n.title.bg} ${n.id}`);

describe('inAdminListOrder', () => {
  it('puts the nights in the order of their Bulgarian titles, capitals or not', () => {
    const nights = [night('1', 'Хелоуин'), night('2', 'вечер на джина'), night('3', 'Нова година'), night('4', 'Бохо')];

    expect(titles(inAdminListOrder(nights))).toEqual(['Бохо 4', 'вечер на джина 2', 'Нова година 3', 'Хелоуин 1']);
  });

  it('puts two nights with the same title in the order of their ids', () => {
    const nights = [night('b', 'Хелоуин'), night('c', 'Бохо'), night('a', 'Хелоуин')];

    expect(titles(inAdminListOrder(nights))).toEqual(['Бохо c', 'Хелоуин a', 'Хелоуин b']);
  });
});
