// Seam: the domain layer, without HTTP or a database. A HappyHourWindow is the hours of one night's happy hour, written
// on the weekday of its evening and read the way a night's hours are: a time from 12:00 on is that evening, a time before
// 12:00 is after midnight. It must start before it ends on that reading (#65, H2).
import { describe, expect, it } from 'vitest';
import { HappyHourWindow, InvalidHappyHourWindowError } from '../../src/domain/happy-hour/happy-hour-window.ts';
import { TimeOfDay } from '../../src/domain/shared/time-of-day.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const window = (from: string, to: string) => HappyHourWindow.of({ from: TimeOfDay.parse(from), to: TimeOfDay.parse(to) });

describe('HappyHourWindow', () => {
  it('keeps its times', () => {
    const evening = window('18:00', '20:00');

    expect(evening.from.toString()).toBe('18:00');
    expect(evening.to.toString()).toBe('20:00');
  });

  it.each([
    ['an evening', '18:00', '20:00'],
    ['one that starts at noon', '12:00', '14:00'],
    ['one that runs past midnight', '23:00', '01:00'],
    ['one that ends just before noon, the next morning', '22:00', '11:59'],
    ['one in the small hours of the night, after midnight', '00:30', '01:30'],
    ['one that starts at midnight', '00:00', '02:00'],
    ['one that ends at the last minute of the day', '20:00', '23:59'],
  ])('allows %s', (_case, from, to) => {
    expect(window(from, to).from.toString()).toBe(from);
  });

  it.each([
    ['one that ends before it starts', '20:00', '18:00'],
    ['one that ends when it starts', '18:00', '18:00'],
    ['one that ends at noon, which is the evening, before it starts after midnight', '10:00', '12:00'],
    ['two small-hours times in the wrong order', '02:00', '00:30'],
    ['one that starts after midnight and ends in the evening', '01:00', '23:00'],
    ['one in the morning, ending in the afternoon', '11:00', '13:00'],
    ['one that starts in the evening and ends the evening before', '23:00', '22:00'],
  ])('refuses %s', (_case, from, to) => {
    expectRefusal(() => window(from, to), InvalidHappyHourWindowError);
  });

  it('is equal to a window of the same times', () => {
    expect(window('18:00', '20:00').equals(window('18:00', '20:00'))).toBe(true);
    expect(window('18:00', '20:00').equals(window('18:00', '21:00'))).toBe(false);
  });
});
