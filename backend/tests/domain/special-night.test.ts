// Seam: the domain layer, without HTTP or a database. A Special night is a themed night the bar runs (Halloween, New
// Year's Eve, a guest bartender): a bilingual title, an optional short text, and a Banner, which it always has. An
// Admin makes as many as they like and keeps them, to switch on again another time. (Its menu's own rules are in
// special-night-menu.test.ts; what may be On, in special-night-on.test.ts.)
import { describe, expect, it } from 'vitest';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { Money } from '../../src/domain/shared/money.ts';
import type { Photo } from '../../src/domain/shared/photo.ts';
import { BannerRequiredError, SpecialNight, type SpecialNightDetails } from '../../src/domain/special-nights/special-night.ts';
import { expectRefusal } from '../support/expect-refusal.ts';
import { bannerIn } from '../support/special-night-domain.ts';

const HALLOWEEN: SpecialNightDetails = {
  title: LocalizedText.of({ bg: 'Хелоуин', en: 'Halloween' }),
  shortText: LocalizedText.of({ bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' }),
  menu: { ownGroups: [], picks: [] },
  showsRegularMenu: false,
};

/** A Banner in the file named `file`, in a file named as the backend names one unless given. */
const banner = (file = '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp') => bannerIn(file);

describe('SpecialNight', () => {
  describe('when created', () => {
    it('keeps its title, its short text and its Banner, under an id of its own', () => {
      const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });

      expect(night.id).toMatch(/^[0-9a-f-]{36}$/);
      expect([night.title.en, night.shortText?.en, night.banner.file]).toEqual([
        'Halloween',
        'DJ from 22:00, dress code black',
        '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp',
      ]);
    });

    it('may have no short text', () => {
      const night = SpecialNight.create({ details: { ...HALLOWEEN, shortText: null }, banner: banner() });

      expect(night.shortText).toBeNull();
    });

    it('shows the regular menu under its own only when the Admin says so (#59)', () => {
      expect(SpecialNight.create({ details: HALLOWEEN, banner: banner() }).showsRegularMenu).toBe(false);
      expect(SpecialNight.create({ details: { ...HALLOWEEN, showsRegularMenu: true }, banner: banner() }).showsRegularMenu).toBe(true);
    });
  });

  describe('when edited', () => {
    it('takes the new title, short text and Banner, and stays the same night', () => {
      const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });
      const { id } = night;
      const title = LocalizedText.of({ bg: 'Хелоуин 2026', en: 'Halloween 2026' });

      night.edit({ details: { ...HALLOWEEN, title, shortText: null }, banner: banner('new-banner.webp') });

      expect([night.id, night.title.en, night.shortText, night.banner.file]).toEqual([id, 'Halloween 2026', null, 'new-banner.webp']);
    });

    it('switches the regular menu under its own on, and off again (#59)', () => {
      const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });

      night.edit({ details: { ...HALLOWEEN, showsRegularMenu: true }, banner: banner() });
      expect(night.showsRegularMenu).toBe(true);

      night.edit({ details: HALLOWEEN, banner: banner() });
      expect(night.showsRegularMenu).toBe(false);
    });
  });

  describe('when duplicated', () => {
    it('makes another night, called "… (копие)" / "… (copy)", with the same short text and the Banner given', () => {
      const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });

      const copy = night.duplicate({ banner: banner('copy-of-the-banner.webp') });

      expect(copy.id).not.toBe(night.id);
      expect([copy.title.bg, copy.title.en, copy.shortText?.en, copy.banner.file]).toEqual([
        'Хелоуин (копие)',
        'Halloween (copy)',
        'DJ from 22:00, dress code black',
        'copy-of-the-banner.webp',
      ]);
      expect([night.title.en, night.banner.file], 'the night copied, as it was').toEqual(['Halloween', '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp']);
    });

    it('copies the menu: its Own groups with their MenuItems, and its Picks with their Night prices', () => {
      const potions = {
        id: null,
        name: LocalizedText.of({ bg: 'Отвари', en: 'Potions' }),
        servingSize: null,
        items: [{ id: null, name: LocalizedText.of({ bg: 'Вещерска отвара', en: 'Witch’s brew' }), note: null, price: null, hidden: true }],
      };
      const picks = [
        { kind: 'cocktail' as const, id: 'tarator', nightPrice: Money.ofCents(800) },
        { kind: 'category' as const, id: 'whisky', nightPrice: null },
      ];
      const night = SpecialNight.create({ details: { ...HALLOWEEN, menu: { ownGroups: [potions], picks } }, banner: banner() });

      const copy = night.duplicate({ banner: banner('copy.webp') });

      expect([copy.ownGroups, copy.picks]).toEqual([night.ownGroups, night.picks]);
      expect(copy.ownGroups[0]?.items[0]).toMatchObject({ price: null, hidden: true });
    });

    it('copies whether it shows the regular menu under its own (#59)', () => {
      const night = SpecialNight.create({ details: { ...HALLOWEEN, showsRegularMenu: true }, banner: banner() });

      expect(night.duplicate({ banner: banner('copy.webp') }).showsRegularMenu).toBe(true);
    });

    it('with no short text, makes a copy with none', () => {
      const night = SpecialNight.create({ details: { ...HALLOWEEN, shortText: null }, banner: banner() });

      expect(night.duplicate({ banner: banner('copy.webp') }).shortText).toBeNull();
    });
  });

  describe('without a Banner', () => {
    // The type says a night always has its Banner; these are the callers whose type doesn't (JavaScript, a value cast).
    const none = undefined as unknown as Photo;

    it('is refused when created', () => {
      expectRefusal(() => SpecialNight.create({ details: HALLOWEEN, banner: none }), BannerRequiredError);
    });

    it('is refused when loaded back', () => {
      expectRefusal(() => SpecialNight.restore({ id: 'the-halloween', details: HALLOWEEN, menu: { ownGroups: [], picks: [] }, banner: none }), BannerRequiredError);
    });

    it('is refused when edited, and the night keeps what it had', () => {
      const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });

      expectRefusal(() => night.edit({ details: { ...HALLOWEEN, shortText: null }, banner: none }), BannerRequiredError);
      expect([night.shortText?.en, night.banner.file]).toEqual(['DJ from 22:00, dress code black', '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp']);
    });
  });

  it('refuses to have its Banner taken away, and keeps it', () => {
    const night = SpecialNight.create({ details: HALLOWEEN, banner: banner() });

    expectRefusal(() => night.removeBanner(), BannerRequiredError);
    expect(night.banner.file).toBe('3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp');
  });
});
