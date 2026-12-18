// Seam: a fully composed backend, started on a database made to look as it did before #65: the venue settings stored with
// the happy hour inside them (one window, one percentage), and no `happyHour` collection. There is no migration to run by
// hand: a backend builds the starting happy hour from those venue settings as it starts (the live database on its first
// start after the deploy too), so the live site reads as it did. The documents are written straight into the database,
// as no request can store what an older backend stored; everything is then read over HTTP only.
import { describe, expect, it } from 'vitest';
import { expectStatus } from '../support/expect-status.ts';
import { adminHappyHour, NO_WEEK, publicHappyHour, saveHappyHour, STARTING_HAPPY_HOUR } from '../support/happy-hour.ts';
import { asAdmin, createTestBackend, freshDatabase } from '../support/test-backend.ts';
import { adminVenueSettings, saveVenueSettings, SITE_VENUE_SETTINGS } from '../support/venue-settings.ts';

const { happyHour: _happyHour, ...SETTINGS_WITHOUT_HAPPY_HOUR } = SITE_VENUE_SETTINGS;

/** The VenueSettings as a backend before #65 stored them, with its happy hour inside. */
const venueSettingsBefore65 = (happyHour: { from: string; to: string; discountPercent: number }) => ({
  _id: 'venue-settings' as const,
  ...SETTINGS_WITHOUT_HAPPY_HOUR,
  happyHour,
});

/** A database as it was before #65: the venue settings given, and no happy hour of its own. */
async function databaseBefore65(happyHour: { from: string; to: string; discountPercent: number } | null) {
  const db = await freshDatabase();
  if (happyHour !== null) await db.collection<{ _id: string }>('venueSettings').insertOne(venueSettingsBefore65(happyHour));
  return db;
}

const OLD = { from: '19:00', to: '21:00', discountPercent: 30 };

describe('a backend started on a database from before #65', () => {
  it('builds the starting happy hour from the stored venue settings: on, every weekday that window, that percentage', async () => {
    const api = await createTestBackend({ db: await databaseBefore65(OLD) });

    expect(await publicHappyHour(api)).toEqual({
      ...STARTING_HAPPY_HOUR,
      week: Object.fromEntries(Object.keys(NO_WEEK).map((weekday) => [weekday, { from: '19:00', to: '21:00' }])),
      discountPercent: 30,
    });
  });

  it('answers /public/venue-settings as it did, happyHour included', async () => {
    const api = await createTestBackend({ db: await databaseBefore65(OLD) });

    const response = await api.get('/public/venue-settings');

    expectStatus(response, 200);
    expect(response.body).toEqual({ ...SETTINGS_WITHOUT_HAPPY_HOUR, happyHour: OLD });
  });

  it('answers /admin/venue-settings as it did too, for the admin panel from before', async () => {
    const { api } = await asAdmin({ db: await databaseBefore65(OLD) });

    expect(await adminVenueSettings(api)).toEqual({ ...SETTINGS_WITHOUT_HAPPY_HOUR, happyHour: OLD });
  });

  it('keeps the old happy hour as the old site falls back on it when the new one is off, and across a save of the hours', async () => {
    const { api } = await asAdmin({ db: await databaseBefore65(OLD) });
    await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, on: false, discountPercent: 70 });
    await saveVenueSettings(api, { ...SETTINGS_WITHOUT_HAPPY_HOUR, weeklySchedule: { ...SITE_VENUE_SETTINGS.weeklySchedule, monday: null } });

    const response = await api.get('/public/venue-settings');

    expect(response.body.happyHour).toEqual(OLD);
    expect(response.body.weeklySchedule.monday).toBeNull();
  });

  it("does not replace the happy hour an Admin saved when the backend starts again", async () => {
    const db = await databaseBefore65(OLD);
    const { api } = await asAdmin({ db });
    const saved = { ...STARTING_HAPPY_HOUR, on: false, week: NO_WEEK, discountPercent: 15 };
    await saveHappyHour(api, saved);

    const restarted = await asAdmin({ db });

    expect(await adminHappyHour(restarted.api)).toEqual(saved);
  });

  it('starts as 18:00–20:00 every night at 50 % on a database with no venue settings at all', async () => {
    const api = await createTestBackend({ db: await databaseBefore65(null) });

    expect(await publicHappyHour(api)).toEqual(STARTING_HAPPY_HOUR);
  });

  it('starts as it would have with the venue settings saved later too: the starting one is made once, from what is there', async () => {
    const db = await databaseBefore65(null);
    const { api } = await asAdmin({ db });
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);

    expect(await adminHappyHour(api)).toEqual(STARTING_HAPPY_HOUR);
  });
});
