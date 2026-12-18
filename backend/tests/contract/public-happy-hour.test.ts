// Seam: the HTTP API of the fully composed backend. Guests get the HappyHour (#65) from GET /public/happy-hour, without a
// token, in the very shape the admin panel gets: what the site's lines, tags and live prices are drawn from.
import { describe, expect, it } from 'vitest';
import { addCategory, categoryAt } from '../support/categories.ts';
import { expectStatus } from '../support/expect-status.ts';
import { saveHappyHour, STARTING_HAPPY_HOUR, WEEKDAY_HAPPY_HOUR, withChanges } from '../support/happy-hour.ts';
import { createTestBackend } from '../support/test-backend.ts';

describe('GET /public/happy-hour', () => {
  it('gives the starting happy hour until one is saved', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/happy-hour');

    expectStatus(response, 200);
    expect(response.body).toEqual(STARTING_HAPPY_HOUR);
  });

  it('gives exactly what an Admin saved: off, three nights, the main percentage, the note and the overrides', async () => {
    const api = await createTestBackend();
    const shots = await addCategory(api, categoryAt('shots', 'shots-here', 1));
    const saved = withChanges(WEEKDAY_HAPPY_HOUR, { categories: { [shots.id]: 0, signature: 20 } });
    await saveHappyHour(api, saved);

    const response = await api.get('/public/happy-hour');

    expectStatus(response, 200);
    expect(response.body).toEqual(saved);
  });

  it("shows an Admin's save on the next load", async () => {
    const api = await createTestBackend();
    await saveHappyHour(api, WEEKDAY_HAPPY_HOUR);
    const changed = { ...STARTING_HAPPY_HOUR, discountPercent: 25 };
    await saveHappyHour(api, changed);

    const response = await api.get('/public/happy-hour');

    expect(response.body).toEqual(changed);
  });

  it('lets a browser keep it only if it checks back on every load, like every public answer', async () => {
    const api = await createTestBackend();

    const response = await api.get('/public/happy-hour');

    expect(response.headers['cache-control']).toBe('no-cache');
  });
});
