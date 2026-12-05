// Seam: the HTTP API of the fully composed backend, the `photos` collection it keeps the files in, and what it logs. An Admin makes
// Special nights in the admin panel: a title, an optional short text and a Banner, which comes with the night in one
// form upload and is never taken away. A night can be changed (its Banner replaced, or described anew), duplicated
// (with its own copy of the Banner's file) and deleted (its Banner's file with it). The Banner is made ready for the
// site like a Cocktail's photo, but kept up to 1920 px wide.
import { describe, expect, it } from 'vitest';
import { addCocktail, TARATOR, uploadPhoto } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { describeImage, testImage } from '../support/images.ts';
import { fetchPhoto, fileOf, withStoredPhotos } from '../support/photos.ts';
import {
  addSpecialNight,
  adminSpecialNightList,
  asSent,
  EMPTY_MENU,
  HALLOWEEN,
  HALLOWEEN_ALT,
  postSpecialNight,
  withBanner,
  type AdminSpecialNight,
} from '../support/special-nights.ts';
import { asAdmin, createTestBackend } from '../support/test-backend.ts';

/** Party Animals, a night of its own, with no short text. */
const PARTY = { title: { bg: 'Парти животни', en: 'Party Animals' }, shortText: null, menu: EMPTY_MENU };

describe('the Special nights routes', () => {
  it.each([
    ['GET', '/admin/special-nights'],
    ['POST', '/admin/special-nights'],
    ['PUT', '/admin/special-nights/some-id'],
    ['DELETE', '/admin/special-nights/some-id'],
    ['POST', '/admin/special-nights/some-id/duplicate'],
    ['DELETE', '/admin/special-nights/some-id/banner'],
  ] as const)('refuse %s %s without a Session with 401 LOGIN_REQUIRED', async (method, path) => {
    const api = await createTestBackend();

    const response = await api[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path);

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
  });
});

describe('POST /admin/special-nights', () => {
  it('adds a Special night with its Banner, in one form upload, and lists it', async () => {
    const { api } = await asAdmin();

    const response = await postSpecialNight(api, HALLOWEEN, { image: await testImage({ width: 1200, height: 400, format: 'jpeg' }) });

    expectStatus(response, 201);
    expect(response.body).toEqual({
      id: expect.any(String),
      ...HALLOWEEN,
      showsRegularMenu: false,
      banner: { path: expect.stringMatching(/^photos\/[0-9a-f-]{36}\.webp$/), width: 1200, height: 400, alt: HALLOWEEN_ALT },
      on: false,
    });
    expect(await adminSpecialNightList(api)).toEqual([response.body]);
  });

  it('takes a night with no short text', async () => {
    const { api } = await asAdmin();

    const response = await postSpecialNight(api, PARTY);

    expectStatus(response, 201);
    expect(response.body).toMatchObject({ title: PARTY.title, shortText: null });
  });

  it('keeps a Banner wider than 1920 px at 1920 px, as WebP with no EXIF data; the same photo given to a Cocktail is still kept at 1120 px', async () => {
    const { api } = await asAdmin();
    const wide = await testImage({ width: 3000, height: 1000, format: 'jpeg', withPhoneExif: true });

    const night = await addSpecialNight(api, HALLOWEEN, { image: wide });
    const cocktail = await uploadPhoto(api, (await addCocktail(api, TARATOR)).id, wide);

    expect(night.banner).toMatchObject({ width: 1920, height: 640 });
    expect(await describeImage((await fetchPhoto(api, night.banner)).body)).toEqual({
      format: 'webp',
      width: 1920,
      height: 640,
      hasExif: false,
      hasIcc: false,
    });
    expectStatus(cocktail, 200);
    expect(cocktail.body.photo).toMatchObject({ width: 1120, height: 373 });
  });

  it('never enlarges a small Banner', async () => {
    const { api } = await asAdmin();

    const night = await addSpecialNight(api, HALLOWEEN, { image: await testImage({ width: 800, height: 300, format: 'png' }) });

    expect(night.banner).toMatchObject({ width: 800, height: 300 });
  });

  describe('refuses a night it cannot keep with 400 VALIDATION_FAILED, naming each field, and keeps no file', () => {
    it('a night without a Banner', async () => {
      const { api, authorization, storedPhotos } = await withStoredPhotos();

      const response = await api
        .post('/admin/special-nights')
        .set('Authorization', authorization)
        .field('details', JSON.stringify(HALLOWEEN))
        .field('alt.bg', HALLOWEEN_ALT.bg)
        .field('alt.en', HALLOWEEN_ALT.en);

      expectValidationFailed(response, ['file']);
      expect(await adminSpecialNightList(api)).toEqual([]);
      expect(await storedPhotos()).toEqual([]);
    });

    it('a night sent as JSON, which has no Banner', async () => {
      const { api, authorization } = await asAdmin();

      const response = await api.post('/admin/special-nights').set('Authorization', authorization).send({ ...HALLOWEEN, alt: HALLOWEEN_ALT });

      expectValidationFailed(response, ['file']);
      expect(await adminSpecialNightList(api)).toEqual([]);
    });

    it('a blank title, and a short text in one language only', async () => {
      const { api, storedPhotos } = await withStoredPhotos();

      const response = await postSpecialNight(api, { title: { bg: '  ', en: 'Halloween' }, shortText: { bg: 'DJ от 22:00', en: '' } });

      expectValidationFailed(response, ['title.bg', 'shortText.en']);
      expect(await adminSpecialNightList(api)).toEqual([]);
      expect(await storedPhotos()).toEqual([]);
    });

    it('no title and no short text at all: a missing short text is not none, which is null', async () => {
      const { api } = await asAdmin();

      const response = await postSpecialNight(api, {});

      expectValidationFailed(response, ['title', 'shortText']);
    });

    it('a Banner with no English alt text', async () => {
      const { api, storedPhotos } = await withStoredPhotos();

      const response = await postSpecialNight(api, HALLOWEEN, { alt: { bg: HALLOWEEN_ALT.bg } });

      expectValidationFailed(response, ['alt.en']);
      expect(await storedPhotos()).toEqual([]);
    });
  });

  it('answers a Banner that is no photo with 415 UNSUPPORTED_PHOTO, adding nothing and keeping no file', async () => {
    const { api, storedPhotos } = await withStoredPhotos();

    const response = await postSpecialNight(api, HALLOWEEN, { image: Buffer.from('not a photo at all'), filename: 'banner.jpg' });

    expectStatus(response, 415);
    expect(response.body).toEqual({ code: 'UNSUPPORTED_PHOTO', message: expect.stringContaining('JPEG, PNG or WebP') });
    expect(await adminSpecialNightList(api)).toEqual([]);
    expect(await storedPhotos()).toEqual([]);
  });

  it('answers a Banner over 10 MB with 413 PHOTO_TOO_LARGE, adding nothing', async () => {
    const { api } = await asAdmin();

    const response = await postSpecialNight(api, HALLOWEEN, { image: Buffer.alloc(10 * 1024 * 1024 + 1) });

    expectStatus(response, 413);
    expect(response.body).toEqual({ code: 'PHOTO_TOO_LARGE', message: expect.stringContaining('10 MB') });
    expect(await adminSpecialNightList(api)).toEqual([]);
  });
});

describe('GET /admin/special-nights', () => {
  it('lists every night by its Bulgarian title', async () => {
    const { api } = await asAdmin();
    for (const bg of ['Хелоуин', 'Бохо вечер', 'вечер на джина']) await addSpecialNight(api, { ...PARTY, title: { bg, en: bg } });

    const listed = await adminSpecialNightList(api);

    expect(listed.map((night) => night.title.bg)).toEqual(['Бохо вечер', 'вечер на джина', 'Хелоуин']);
  });
});

describe('PUT /admin/special-nights/:id', () => {
  it('as JSON changes the title and the short text, and describes the Banner anew: the same file', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);
    const alt = { bg: 'Тиква със свещ', en: 'A pumpkin with a candle' };

    const response = await api
      .put(`/admin/special-nights/${night.id}`)
      .set('Authorization', authorization)
      .send({ ...asSent(night), title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' }, shortText: null, alt });

    expectStatus(response, 200);
    expect(response.body).toEqual({
      id: night.id,
      title: { bg: 'Хелоуин 2026', en: 'Halloween 2026' },
      shortText: null,
      menu: EMPTY_MENU,
      showsRegularMenu: false,
      banner: { ...night.banner, alt },
      on: false,
    });
    expect(await adminSpecialNightList(api)).toEqual([response.body]);
    expect(await storedPhotos()).toEqual([fileOf(night.banner)]);
  });

  it('as a form upload replaces the Banner with a new file at a new path, and the old file is gone once saved', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);

    const response = await withBanner(api.put(`/admin/special-nights/${night.id}`).set('Authorization', authorization), HALLOWEEN, {
      image: await testImage({ width: 1600, height: 900, format: 'png' }),
    });

    expectStatus(response, 200);
    const replaced: AdminSpecialNight = response.body;
    expect(replaced.banner).toMatchObject({ width: 1600, height: 900, alt: HALLOWEEN_ALT });
    expect(replaced.banner.path).not.toBe(night.banner.path);
    expectStatus(await fetchPhoto(api, replaced.banner), 200);
    expectStatus(await fetchPhoto(api, night.banner), 404);
    expect(await storedPhotos()).toEqual([fileOf(replaced.banner)]);
  });

  it('refuses what it cannot keep with 400 VALIDATION_FAILED, naming each field, and leaves the night and its files as they were', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);

    const json = await api.put(`/admin/special-nights/${night.id}`).set('Authorization', authorization).send({ title: HALLOWEEN.title, shortText: null });
    const form = await withBanner(api.put(`/admin/special-nights/${night.id}`).set('Authorization', authorization), {
      ...HALLOWEEN,
      title: { bg: '', en: 'Halloween' },
    });

    expectValidationFailed(json, ['alt']);
    expectValidationFailed(form, ['title.bg']);
    expect(await adminSpecialNightList(api)).toEqual([night]);
    expect(await storedPhotos()).toEqual([fileOf(night.banner)]);
  });

  it('answers an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND, keeping no file', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();

    const json = await api.put('/admin/special-nights/no-such-night').set('Authorization', authorization).send({ ...HALLOWEEN, alt: HALLOWEEN_ALT });
    const form = await withBanner(api.put('/admin/special-nights/no-such-night').set('Authorization', authorization), HALLOWEEN);

    for (const response of [json, form]) {
      expectStatus(response, 404);
      expect(response.body).toEqual({ code: 'SPECIAL_NIGHT_NOT_FOUND', message: expect.any(String) });
    }
    expect(await storedPhotos()).toEqual([]);
  });
});

describe('DELETE /admin/special-nights/:id/banner', () => {
  it('is refused with 409 BANNER_REQUIRED: the night keeps its Banner, file and all', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);

    const response = await api.delete(`/admin/special-nights/${night.id}/banner`).set('Authorization', authorization);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'BANNER_REQUIRED', message: expect.stringContaining('banner') });
    expect(await adminSpecialNightList(api)).toEqual([night]);
    expectStatus(await fetchPhoto(api, night.banner), 200);
    expect(await storedPhotos()).toEqual([fileOf(night.banner)]);
  });

  it('answers an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.delete('/admin/special-nights/no-such-night/banner').set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body.code).toBe('SPECIAL_NIGHT_NOT_FOUND');
  });
});

describe('POST /admin/special-nights/:id/duplicate', () => {
  it('makes a separate night, called "… (копие)" / "… (copy)", with the same text and its own copy of the Banner file', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);

    const response = await api.post(`/admin/special-nights/${night.id}/duplicate`).set('Authorization', authorization);

    expectStatus(response, 201);
    const copy: AdminSpecialNight = response.body;
    expect(copy).toEqual({
      id: expect.any(String),
      title: { bg: 'Хелоуин (копие)', en: 'Halloween (copy)' },
      shortText: HALLOWEEN.shortText,
      menu: EMPTY_MENU,
      showsRegularMenu: false,
      banner: { ...night.banner, path: expect.stringMatching(/^photos\/[0-9a-f-]{36}\.webp$/) },
      on: false,
    });
    expect(copy.id).not.toBe(night.id);
    expect(copy.banner.path).not.toBe(night.banner.path);
    expect(await storedPhotos()).toEqual([fileOf(night.banner), fileOf(copy.banner)].sort());
    const [original, copied] = [await fetchPhoto(api, night.banner), await fetchPhoto(api, copy.banner)];
    expect(copied.body.equals(original.body), 'the same photo, byte for byte, in a file of its own').toBe(true);
    expect(await adminSpecialNightList(api)).toEqual([night, copy]);
  });

  it('leaves each night its Banner when the other is deleted', async () => {
    const { api, authorization } = await withStoredPhotos();
    const night = await addSpecialNight(api);
    const copy: AdminSpecialNight = (await api.post(`/admin/special-nights/${night.id}/duplicate`).set('Authorization', authorization)).body;

    expectStatus(await api.delete(`/admin/special-nights/${night.id}`).set('Authorization', authorization), 204);

    expectStatus(await fetchPhoto(api, copy.banner), 200);
    expect(await adminSpecialNightList(api)).toEqual([copy]);
  });

  it('answers an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND, keeping no file', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();

    const response = await api.post('/admin/special-nights/no-such-night/duplicate').set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body.code).toBe('SPECIAL_NIGHT_NOT_FOUND');
    expect(await storedPhotos()).toEqual([]);
  });
});

describe('DELETE /admin/special-nights/:id', () => {
  it('removes the night and its Banner file', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const night = await addSpecialNight(api);
    const party = await addSpecialNight(api, PARTY);

    const response = await api.delete(`/admin/special-nights/${night.id}`).set('Authorization', authorization);

    expectStatus(response, 204);
    expect(await adminSpecialNightList(api)).toEqual([party]);
    expectStatus(await fetchPhoto(api, night.banner), 404);
    expect(await storedPhotos()).toEqual([fileOf(party.banner)]);
  });

  it('answers an id no night has with 404 SPECIAL_NIGHT_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.delete('/admin/special-nights/no-such-night').set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'SPECIAL_NIGHT_NOT_FOUND', message: expect.any(String) });
  });
});

// Removing a file no night uses any more is tidying up after a change that is already saved. When the database
// refuses, the change still stands and is answered as usual; the file stays in the `photos` collection, used by
// nothing, and is logged.
describe('a Banner file the database won’t remove', () => {
  it('replacing the Banner still answers with the new one, and logs the old file left behind', async () => {
    const { api, authorization, stuck, logged } = await withStoredPhotos();
    const night = await addSpecialNight(api);
    stuck(night.banner);

    const response = await withBanner(api.put(`/admin/special-nights/${night.id}`).set('Authorization', authorization), HALLOWEEN);

    expectStatus(response, 200);
    expect(await adminSpecialNightList(api)).toEqual([response.body]);
    expect(logged).toEqual([expect.stringContaining(fileOf(night.banner))]);
  });

  it('deleting the night still answers 204, and logs the file left behind', async () => {
    const { api, authorization, stuck, logged } = await withStoredPhotos();
    const night = await addSpecialNight(api);
    stuck(night.banner);

    const response = await api.delete(`/admin/special-nights/${night.id}`).set('Authorization', authorization);

    expectStatus(response, 204);
    expect(await adminSpecialNightList(api)).toEqual([]);
    expect(logged).toEqual([expect.stringContaining(fileOf(night.banner))]);
  });
});
