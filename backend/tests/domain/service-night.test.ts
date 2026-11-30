// Seam: the domain layer, without HTTP or a database. A ServiceNight is the bar's night, named by the date it opens
// on: a moment after midnight and before the previous day's closing time still belongs to the previous date's.
import { describe, expect, it } from 'vitest';
import { WEEKDAYS, type Weekday } from '../../src/domain/shared/calendar-date.ts';
import { ServiceNight } from '../../src/domain/shared/service-night.ts';
import { DayHours, WeeklySchedule } from '../../src/domain/shared/weekly-schedule.ts';
import { BAR_HOURS, open } from '../support/bar-hours.ts';
import {
  SERVICE_NIGHT_CASES,
  SERVICE_NIGHT_CASES_CLOSING_AT_MIDNIGHT,
  SERVICE_NIGHT_CASES_ON_CLOSED_DAYS,
} from '../support/service-night-cases.ts';

/** The ServiceNight of a moment given as Sofia local time (late November is UTC+2), as YYYY-MM-DD. */
const serviceNightAt = (sofiaTime: string, schedule = BAR_HOURS) =>
  ServiceNight.at(new Date(`${sofiaTime}+02:00`), schedule).date.toString();

describe('ServiceNight', () => {
  it.each(SERVICE_NIGHT_CASES)('puts $when in the ServiceNight of $serviceNight', ({ sofiaTime, serviceNight }) => {
    expect(serviceNightAt(sofiaTime)).toBe(serviceNight);
  });

  it("reads the moment on Sofia's clock, wherever the server runs", () => {
    // Sunday 22:30 in UTC is Monday 00:30 in Sofia: past Sunday's 23:30 close, so Monday's ServiceNight.
    expect(ServiceNight.at(new Date('2026-11-22T22:30:00Z'), BAR_HOURS).date.toString()).toBe('2026-11-23');
  });

  it("follows Sofia's summer time", () => {
    // Sunday 5 July 2026, 01:30 in Sofia, which is UTC+3 in summer
    expect(ServiceNight.at(new Date('2026-07-05T01:30:00+03:00'), BAR_HOURS).date.toString()).toBe('2026-07-04');
  });

  // The weeks other than the bar's, and their cases, are shared with the site's copy of the rule as well
  describe.each([
    ['on closed days (Monday and Saturday)', SERVICE_NIGHT_CASES_ON_CLOSED_DAYS],
    ['on a day that closes at exactly midnight (Saturday)', SERVICE_NIGHT_CASES_CLOSING_AT_MIDNIGHT],
  ])('%s', (_, { changes, cases }) => {
    // the bar's hours, with the days the week changes
    const week = WeeklySchedule.of(Object.fromEntries(WEEKDAYS.map(day => {
      const change = changes[day];
      const hours = change === undefined ? BAR_HOURS.hoursOn(day) : change === null ? DayHours.closed() : open(change.opensAt, change.closesAt);
      return [day, hours];
    })) as Record<Weekday, DayHours>);

    it.each(cases)('puts $when in the ServiceNight of $serviceNight', ({ sofiaTime, serviceNight }) => {
      expect(serviceNightAt(sofiaTime, week)).toBe(serviceNight);
    });
  });
});
