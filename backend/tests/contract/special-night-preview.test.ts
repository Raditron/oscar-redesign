// Seam: the HTTP API of the fully composed backend. An Admin previews any Special night, on or off (#50): GET
// /admin/special-nights/:id/preview answers it as guests would see it, in the very shape GET /public/special-night
// answers the night that is On. Only an Admin may: it needs a Session. Previewing never changes which night is on.
import { describe, expect, it } from 'vitest';
import { addCocktail, NEGRONI } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import {
  addSpecialNight,
  cocktailPick,
  HALLOWEEN,
  newGroup,
  newLine,
  nightGuestsSee,
  previewNight,
  switchOff,
  switchOn,
  titlesOn,
} from '../support/special-nights.ts';
import { createTestBackend } from '../support/test-backend.ts';

/** A night of its own, named the same in both languages, with one line of its own. */
const night = (en: string) => ({ title: { bg: en, en }, shortText: null, menu: { ownGroups: [newGroup('Potions', [newLine('Witch’s brew')])], picks: [] } });

describe('GET /admin/special-nights/:id/preview', () => {
  it('refuses a request with no Session with 401 LOGIN_REQUIRED', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));

    const response = await api.get(`/admin/special-nights/${halloween.id}/preview`);

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
  });

  it('answers a night that is off as guests would see it: what the public read answers once it is switched on', async () => {
    const api = await createTestBackend();
    const negroni = await addCocktail(api, NEGRONI);
    const halloween = await addSpecialNight(api, { ...HALLOWEEN, menu: { ownGroups: [newGroup('Potions', [newLine('Witch’s brew')])], picks: [cocktailPick(negroni.id, 900)] } });

    const preview = await previewNight(api, halloween.id);

    expectStatus(preview, 200);
    expect(await titlesOn(api), 'it is still off').toEqual([]);
    expectStatus(await switchOn(api, halloween.id), 204);
    expect(preview.body).toEqual(await nightGuestsSee(api));
  });

  it('has no browser or cache on the way keep the preview: a night guests can\'t see stays with the Admin who asked', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));

    const preview = await previewNight(api, halloween.id);

    expectStatus(preview, 200);
    expect(preview.headers['cache-control']).toBe('no-store');
  });

  it('answers the night that is on, too', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);

    const preview = await previewNight(api, halloween.id);

    expectStatus(preview, 200);
    expect(preview.body).toEqual(await nightGuestsSee(api));
  });

  it('leaves the night that is on, on: previewing another one changes nothing guests see', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    const newYear = await addSpecialNight(api, night('New Year'));
    expectStatus(await switchOn(api, halloween.id), 204);

    const preview = await previewNight(api, newYear.id);

    expect(preview.body.title.en).toBe('New Year');
    expect(await titlesOn(api)).toEqual(['Halloween']);
    expect((await nightGuestsSee(api)).title.en).toBe('Halloween');
  });

  it('answers a night switched off as it was, and leaves it off', async () => {
    const api = await createTestBackend();
    const halloween = await addSpecialNight(api, night('Halloween'));
    expectStatus(await switchOn(api, halloween.id), 204);
    const whileOn = await nightGuestsSee(api);
    expectStatus(await switchOff(api, halloween.id), 204);

    const preview = await previewNight(api, halloween.id);

    expect(preview.body).toEqual(whileOn);
    expect(await nightGuestsSee(api)).toBeNull();
  });

  it('answers an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND', async () => {
    const api = await createTestBackend();

    const response = await previewNight(api, 'no-such-night');

    expectStatus(response, 404);
    expect(response.body.code).toBe('SPECIAL_NIGHT_NOT_FOUND');
  });
});
