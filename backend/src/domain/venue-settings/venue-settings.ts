import type { WeeklySchedule } from '../shared/weekly-schedule.ts';
import type { Contacts } from './contacts.ts';

/** What an Admin says about the VenueSettings: all of it, since it is replaced whole. */
export interface VenueSettingsDetails {
  readonly weeklySchedule: WeeklySchedule;
  readonly contacts: Contacts;
}

/**
 * The bar's own details that the site shows: its WeeklySchedule and Contacts. There is exactly one. (Its happy hour was
 * kept here until #65; it is an aggregate of its own now, HappyHour.)
 *
 * An aggregate, and a singleton: there is no second VenueSettings to tell it apart from, so it needs no id, and an
 * Admin's save replaces it whole. Its WeeklySchedule is also what decides the current ServiceNight, so it is what
 * makes an Event upcoming or past (see the ScheduleProvider port).
 *
 * Why `of` rather than an Event's `create`, `restore` and `edit`: those exist to keep an identity across changes, and
 * this has none to keep. Every save is a whole new VenueSettings, built and checked like a value object, that takes
 * the old one's place; nothing is changed in place, so there is no method to change it. The repository loads one
 * back through `of` as well.
 */
export class VenueSettings {
  private readonly _weeklySchedule: WeeklySchedule;
  private readonly _contacts: Contacts;

  private constructor(details: VenueSettingsDetails) {
    this._weeklySchedule = details.weeklySchedule;
    this._contacts = details.contacts;
  }

  static of(details: VenueSettingsDetails): VenueSettings {
    return new VenueSettings(details);
  }

  get weeklySchedule(): WeeklySchedule {
    return this._weeklySchedule;
  }

  get contacts(): Contacts {
    return this._contacts;
  }
}
