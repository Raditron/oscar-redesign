// Seam: the HTTP API of the fully composed backend, for the compatibility of #65 (H13). The live site, until its new files
// are uploaded, reads `happyHour { from, to, discountPercent }` from /public/venue-settings and crashes without it, and the
// admin panel of before PUTs the venue settings with a `happyHour`. So the answer keeps one, worked out from the HappyHour,
// and the PUT takes one and ignores it.
import { describe, expect, it } from 'vitest';
import { expectStatus } from '../support/expect-status.ts';
import { adminHappyHour, NO_WEEK, saveHappyHour, STARTING_HAPPY_HOUR, WEEKDAY_HAPPY_HOUR } from '../support/happy-hour.ts';
import { asAdmin, createTestBackend } from '../support/test-backend.ts';
import { saveVenueSettings, SITE_VENUE_SETTINGS } from '../support/venue-settings.ts';

const { weeklySchedule, contacts } = SITE_VENUE_SETTINGS;

/** What the old site reads, from /public/venue-settings. */
async function oldSiteHappyHour(api: Awaited<ReturnType<typeof createTestBackend>>) {
  const response = await api.get('/public/venue-settings');
  expectStatus(response, 200);
  return response.body.happyHour;
}

describe('the happy hour in /public/venue-settings, for the site as it is live', () => {
  it('is 18:00–20:00 at 50 % on a backend that has never had another, as the site always had it', async () => {
    const api = await createTestBackend();
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);

    expect(await oldSiteHappyHour(api)).toEqual({ from: '18:00', to: '20:00', discountPercent: 50 });
  });

  it("follows the HappyHour: the first weekday that has a window, Monday first, and the main percentage", async () => {
    const api = await createTestBackend();
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);
    await saveHappyHour(api, {
      ...STARTING_HAPPY_HOUR,
      week: { ...NO_WEEK, saturday: { from: '22:00', to: '23:30' }, wednesday: { from: '19:00', to: '21:00' } },
      discountPercent: 30,
    });

    expect(await oldSiteHappyHour(api)).toEqual({ from: '19:00', to: '21:00', discountPercent: 30 });
  });

  it('is the first night even when it runs past midnight, as nothing is made up', async () => {
    const api = await createTestBackend();
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);
    await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, week: { ...NO_WEEK, friday: { from: '23:00', to: '01:00' } }, discountPercent: 40 });

    expect(await oldSiteHappyHour(api)).toEqual({ from: '23:00', to: '01:00', discountPercent: 40 });
  });

  it('keeps the last values when the happy hour is off', async () => {
    const api = await createTestBackend();
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);
    await saveHappyHour(api, { ...WEEKDAY_HAPPY_HOUR, on: false });

    expect(await oldSiteHappyHour(api)).toEqual({ from: '18:00', to: '20:00', discountPercent: 50 });
  });

  it('keeps the last values when no weekday has a window', async () => {
    const api = await createTestBackend();
    await saveVenueSettings(api, SITE_VENUE_SETTINGS);
    await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, week: NO_WEEK, discountPercent: 90 });

    expect(await oldSiteHappyHour(api)).toEqual({ from: '18:00', to: '20:00', discountPercent: 50 });
  });

  it("is in /admin/venue-settings too, and in a save's answer, for the admin panel of before", async () => {
    const { api, authorization } = await asAdmin();
    await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, week: { ...NO_WEEK, tuesday: { from: '17:00', to: '19:00' } }, discountPercent: 20 });

    const saved = await api.put('/admin/venue-settings').set('Authorization', authorization).send(SITE_VENUE_SETTINGS);
    const read = await api.get('/admin/venue-settings').set('Authorization', authorization);

    expect(saved.body.happyHour).toEqual({ from: '17:00', to: '19:00', discountPercent: 20 });
    expect(read.body.happyHour).toEqual({ from: '17:00', to: '19:00', discountPercent: 20 });
  });
});

describe('PUT /admin/venue-settings from the admin panel of before, with a happyHour in it', () => {
  it('saves the hours and the contacts, and answers 200', async () => {
    const { api, authorization } = await asAdmin();
    const changed = { weeklySchedule: { ...weeklySchedule, monday: null }, contacts: { ...contacts, generalEmail: 'hello@oscarclubsofia.com' } };

    const response = await api
      .put('/admin/venue-settings')
      .set('Authorization', authorization)
      .send({ ...changed, happyHour: { from: '19:00', to: '21:00', discountPercent: 30 } });

    expectStatus(response, 200);
    expect(response.body).toMatchObject(changed);
  });

  it('ignores the happy hour in it: the HappyHour is as it was, and so is what the old site reads', async () => {
    const { api, authorization } = await asAdmin();
    await saveHappyHour(api, WEEKDAY_HAPPY_HOUR);

    const response = await api
      .put('/admin/venue-settings')
      .set('Authorization', authorization)
      .send({ ...SITE_VENUE_SETTINGS, happyHour: { from: '19:00', to: '21:00', discountPercent: 30 } });

    expectStatus(response, 200);
    expect(response.body.happyHour).toEqual({ from: '18:00', to: '20:00', discountPercent: 50 });
    expect(await adminHappyHour(api)).toEqual(WEEKDAY_HAPPY_HOUR);
  });

  it('ignores a happy hour it could not have kept too, even one that is not a happy hour at all', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api
      .put('/admin/venue-settings')
      .set('Authorization', authorization)
      .send({ ...SITE_VENUE_SETTINGS, happyHour: { from: '00:30', to: '02:00', discountPercent: 0 } });

    expectStatus(response, 200);
    expect(await adminHappyHour(api)).toEqual(STARTING_HAPPY_HOUR);
  });

  it('takes the body with no happyHour at all, as the admin panel of after will send it', async () => {
    const { api, authorization } = await asAdmin();
    const { happyHour: _happyHour, ...withoutHappyHour } = SITE_VENUE_SETTINGS;

    const response = await api.put('/admin/venue-settings').set('Authorization', authorization).send(withoutHappyHour);

    expectStatus(response, 200);
    expect(response.body).toEqual(SITE_VENUE_SETTINGS);
  });
});
