// Seam: the domain layer, without HTTP or a database. The HappyHour is when and how much the bar discounts its drinks:
// a switch, a window for each weekday's night, a main percentage, a note, and overrides from 0 to 100 for categories and
// drinks. The rule of the percentage lives here (#65).
import { describe, expect, it } from 'vitest';
import {
  HappyHour,
  InvalidDiscountOverrideError,
  InvalidDiscountPercentError,
} from '../../src/domain/happy-hour/happy-hour.ts';
import { STARTING_ONE_WINDOW } from '../../src/domain/happy-hour/one-window-happy-hour.ts';
import { eachWeekday, WEEKDAYS } from '../../src/domain/shared/calendar-date.ts';
import { expectRefusal } from '../support/expect-refusal.ts';
import { happyHourOf, window } from '../support/happy-hour-domain.ts';

describe('HappyHour', () => {
  it('keeps its switch, its nights, its main percentage, its note and its overrides', () => {
    const happyHour = happyHourOf({
      on: false,
      week: { wednesday: window('18:00', '20:00'), friday: window('23:00', '01:00'), saturday: window('00:30', '01:30') },
      discountPercent: 40,
      note: { bg: 'Само на бара', en: 'At the bar only' },
      categories: { shots: 0 },
      drinks: { negroni: 60 },
    });

    expect(happyHour.on).toBe(false);
    expect(happyHour.windowOn('wednesday')?.to.toString()).toBe('20:00');
    expect(happyHour.windowOn('friday')?.to.toString()).toBe('01:00');
    expect(happyHour.windowOn('saturday')?.from.toString()).toBe('00:30');
    expect(happyHour.windowOn('monday')).toBeNull();
    expect(happyHour.discountPercent).toBe(40);
    expect(happyHour.note?.en).toBe('At the bar only');
    expect(happyHour.categoryOverrides.get('shots')).toBe(0);
    expect(happyHour.drinkOverrides.get('negroni')).toBe(60);
  });

  it('is not changed by the objects it was made from being changed afterwards', () => {
    const categories = new Map([['shots', 20]]);
    const happyHour = HappyHour.of({ on: true, week: eachWeekday(() => null), discountPercent: 50, note: null, categories, drinks: new Map() });
    categories.set('shots', 90);

    expect(happyHour.categoryOverrides.get('shots')).toBe(20);
  });

  describe('the main percentage', () => {
    it.each([1, 50, 100])('allows %i %', (percent) => {
      expect(happyHourOf({ discountPercent: percent }).discountPercent).toBe(percent);
    });

    it.each([
      ['nothing off', 0],
      ['more than everything off', 101],
      ['a negative discount', -10],
      ['a fraction of a percent', 12.5],
      ['not a number', Number.NaN],
    ])('refuses %s', (_case, percent) => {
      expectRefusal(() => happyHourOf({ discountPercent: percent }), InvalidDiscountPercentError);
    });
  });

  describe('an override', () => {
    it.each([0, 1, 100])('allows %i %, in a category and in a drink', (percent) => {
      const happyHour = happyHourOf({ categories: { shots: percent }, drinks: { negroni: percent } });

      expect(happyHour.percentFor({ category: 'shots', drink: 'b52' })).toBe(percent);
      expect(happyHour.percentFor({ category: 'other', drink: 'negroni' })).toBe(percent);
    });

    it.each([
      ['below 0', -1],
      ['above 100', 101],
      ['a fraction', 2.5],
      ['not a number', Number.NaN],
    ])('refuses %s, in a category', (_case, percent) => {
      expectRefusal(() => happyHourOf({ categories: { shots: percent } }), InvalidDiscountOverrideError);
    });

    it('refuses one in a drink, and says which', () => {
      expect(() => happyHourOf({ drinks: { negroni: 101 } })).toThrow(/negroni/);
      expectRefusal(() => happyHourOf({ drinks: { negroni: 101 } }), InvalidDiscountOverrideError);
    });
  });

  // the example of #66's acceptance: main 40 %, the shots left out, one cocktail at 60 %
  describe('the percentage for a drink', () => {
    const happyHour = happyHourOf({ discountPercent: 40, categories: { shots: 0, classic: 25 }, drinks: { negroni: 60, 'a-shot': 90 } });

    it('is the main percentage when nothing is said of the drink or its category', () => {
      expect(happyHour.percentFor({ category: 'signature', drink: 'sunrise' })).toBe(40);
    });

    it("is the category's when it has one and the drink has none", () => {
      expect(happyHour.percentFor({ category: 'classic', drink: 'mojito' })).toBe(25);
    });

    it('is 0 for a drink in a category that is left out', () => {
      expect(happyHour.percentFor({ category: 'shots', drink: 'b52' })).toBe(0);
    });

    it("is the drink's own, over its category's, whether it is more or less", () => {
      expect(happyHour.percentFor({ category: 'classic', drink: 'negroni' })).toBe(60);
      expect(happyHour.percentFor({ category: 'shots', drink: 'a-shot' })).toBe(90);
    });

    it('is 0 for a drink that is left out, in a category that is not', () => {
      const leftOut = happyHourOf({ discountPercent: 40, drinks: { negroni: 0 } });

      expect(leftOut.percentFor({ category: 'classic', drink: 'negroni' })).toBe(0);
    });
  });

  describe('as the old site reads it, one window and one percentage', () => {
    it('is the first weekday with a window, Monday first, and the main percentage', () => {
      const happyHour = happyHourOf({ discountPercent: 30, week: { saturday: window('22:00', '00:00'), thursday: window('19:00', '21:00') } });

      const old = happyHour.asOneWindow();

      expect(old?.window.from.toString()).toBe('19:00');
      expect(old?.window.to.toString()).toBe('21:00');
      expect(old?.discountPercent).toBe(30);
    });

    it('is nothing when the happy hour is off', () => {
      expect(happyHourOf({ on: false, week: { monday: window('18:00', '20:00') } }).asOneWindow()).toBeUndefined();
    });

    it('is nothing when no night has a window', () => {
      expect(happyHourOf({ week: {} }).asOneWindow()).toBeUndefined();
    });
  });

  describe('starting from the old one window', () => {
    it('is on, every weekday that window, its percentage, no note and no overrides', () => {
      const starting = HappyHour.startingFrom({ window: window('19:00', '21:00'), discountPercent: 30 });

      expect(starting.on).toBe(true);
      for (const weekday of WEEKDAYS) expect(starting.windowOn(weekday)?.from.toString()).toBe('19:00');
      for (const weekday of WEEKDAYS) expect(starting.windowOn(weekday)?.to.toString()).toBe('21:00');
      expect(starting.discountPercent).toBe(30);
      expect(starting.note).toBeNull();
      expect(starting.categoryOverrides.size + starting.drinkOverrides.size).toBe(0);
    });

    it("has the bar's own 18:00–20:00, 50 % to start from when there is nothing older", () => {
      expect(STARTING_ONE_WINDOW.window.from.toString()).toBe('18:00');
      expect(STARTING_ONE_WINDOW.window.to.toString()).toBe('20:00');
      expect(STARTING_ONE_WINDOW.discountPercent).toBe(50);
    });
  });

  describe('without what is no longer there', () => {
    const happyHour = happyHourOf({ categories: { shots: 0, signature: 30, gone: 10 }, drinks: { negroni: 60, deleted: 20 } });

    it('drops the overrides of a category and of a drink that the menu no longer has, and keeps the rest', () => {
      const kept = happyHour.withoutUnknown({ categoryKeys: new Set(['shots', 'signature', 'classic']), drinkIds: new Set(['negroni']) });

      expect([...kept.categoryOverrides]).toEqual([['shots', 0], ['signature', 30]]);
      expect([...kept.drinkOverrides]).toEqual([['negroni', 60]]);
    });

    it('keeps everything else as it was, and leaves the first one as it was', () => {
      const kept = happyHour.withoutUnknown({ categoryKeys: new Set(), drinkIds: new Set() });

      expect(kept.discountPercent).toBe(50);
      expect(kept.on).toBe(true);
      expect(happyHour.categoryOverrides.size).toBe(3);
    });
  });
});
