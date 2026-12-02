// Seam: the HTTP API of the fully composed backend, the `photos` collection it keeps the files in, and what it logs. A Signature cocktail
// comes with its photo (its details and the photo in one form upload, admin-cocktails.test.ts), and an Admin gives it
// a new one with a form upload of its own (PUT /admin/cocktails/:id/photo: the file, and its alt text in both
// languages) or with the details, and changes the alt text alone (PUT …/photo/alt). Its photo is never taken away
// (DELETE …/photo is refused), and a Classic cocktail has none. The backend makes every upload ready for the site
// (WebP, at most 1120 px wide, upright, with no EXIF or GPS data) and serves it to anyone at the photo's path, which
// never changes content. A file no Cocktail uses any more goes.
import { describe, expect, it } from 'vitest';
import { TEST_INSTANT } from '../support/test-instant.ts';
import {
  addCocktail,
  addFeaturedCocktail,
  adminCocktailList,
  givePhoto,
  NEGRONI,
  postCocktail,
  TARATOR,
  TARATOR_ALT,
  uploadPhoto,
  withPhoto as formWithPhoto,
  type AdminCocktail,
} from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { describeImage, phonePhoto, testImage } from '../support/images.ts';
import { fetchPhoto, fileOf, withStoredPhotos, type StoredPhoto } from '../support/photos.ts';
import { asAdmin } from '../support/test-backend.ts';

/** The photo a Cocktail has, failing the test when it has none. */
function photoOf(cocktail: AdminCocktail) {
  if (cocktail.photo === null) throw new Error(`expected ${cocktail.slug} to have a photo`);
  return cocktail.photo;
}

describe('PUT /admin/cocktails/:id/photo', () => {
  it('makes a phone photo ready for the site: WebP, 1120 px wide, with no EXIF or GPS data, and answers with the Cocktail', async () => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await phonePhoto());

    expectStatus(response, 200);
    expect(response.body).toEqual({
      ...added,
      photo: { path: expect.stringMatching(/^photos\/[0-9a-f-]{36}\.webp$/), width: 1120, height: 747, alt: TARATOR_ALT },
    });
    const served = await fetchPhoto(api, response.body.photo);
    expectStatus(served, 200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(await describeImage(served.body)).toEqual({ format: 'webp', width: 1120, height: 747, hasExif: false, hasIcc: false });
  });

  it('lets browsers keep a photo for a year without asking again, and take it only as an image', async () => {
    const { api } = await asAdmin();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const served = await fetchPhoto(api, photoOf(withPhoto));

    expectStatus(served, 200);
    expect(served.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(served.headers['x-content-type-options']).toBe('nosniff');
  });

  it.each(['png', 'webp'] as const)('takes a %s too, and keeps it as WebP', async (format) => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await testImage({ width: 1600, height: 1600, format }), {
      filename: `photo.${format}`,
      contentType: `image/${format}`,
    });

    expectStatus(response, 200);
    expect(response.body.photo).toMatchObject({ path: expect.stringMatching(/\.webp$/), width: 1120, height: 1120 });
  });

  it('turns a photo upright the way the phone was held, then fits its width', async () => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);
    // Stored 3000 wide and 2000 tall, as the sensor saw it; shown a quarter turn round, 2000 wide and 3000 tall.
    const heldUpright = await testImage({ width: 3000, height: 2000, format: 'jpeg', orientation: 6 });

    const response = await uploadPhoto(api, added.id, heldUpright);

    expectStatus(response, 200);
    expect(response.body.photo).toMatchObject({ width: 1120, height: 1680 });
  });

  it('never enlarges a small photo', async () => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await testImage({ width: 560, height: 566, format: 'jpeg' }));

    expectStatus(response, 200);
    expect(response.body.photo).toMatchObject({ width: 560, height: 566 });
  });

  it('judges a file by its contents, not by the name and type the browser gives it', async () => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await testImage({ width: 600, height: 600, format: 'png' }), {
      filename: 'photo.gif',
      contentType: 'image/gif',
    });

    expectStatus(response, 200);
  });

  it.each([
    ['an empty file', async () => Buffer.alloc(0), 'photo.jpg', 'image/jpeg'],
    ['a text file named like a photo', async () => Buffer.from('not a photo at all'), 'photo.jpg', 'image/jpeg'],
    [
      'an SVG, which can carry a script',
      async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'),
      'photo.svg',
      'image/svg+xml',
    ],
    ['a GIF', () => testImage({ width: 100, height: 100, format: 'gif' }), 'photo.gif', 'image/gif'],
    ['a TIFF', () => testImage({ width: 100, height: 100, format: 'tiff' }), 'photo.tif', 'image/tiff'],
    ['a JPEG cut short', async () => (await testImage({ width: 800, height: 800, format: 'jpeg' })).subarray(0, 400), 'photo.jpg', 'image/jpeg'],
  ])('answers %s with 415 UNSUPPORTED_PHOTO, keeping no file and leaving the Cocktail as it was', async (_case, image, filename, contentType) => {
    const { api, storedPhotos } = await withStoredPhotos();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await image(), { filename, contentType });

    expectStatus(response, 415);
    expect(response.body).toEqual({ code: 'UNSUPPORTED_PHOTO', message: expect.stringContaining('JPEG, PNG or WebP') });
    expect(await adminCocktailList(api)).toEqual([added]);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(added))]);
  });

  it('answers a Classic cocktail with 409 CLASSIC_WITH_PHOTO, keeping no file: a Classic has no photo', async () => {
    const { api, storedPhotos } = await withStoredPhotos();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await uploadPhoto(api, negroni.id, await phonePhoto());

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'CLASSIC_WITH_PHOTO', message: expect.stringContaining('signature') });
    expect(await adminCocktailList(api)).toEqual([negroni]);
    expect(await storedPhotos()).toEqual([]);
  });

  it('answers a file over 10 MB with 413 PHOTO_TOO_LARGE', async () => {
    const { api } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, Buffer.alloc(10 * 1024 * 1024 + 1));

    expectStatus(response, 413);
    expect(response.body).toEqual({ code: 'PHOTO_TOO_LARGE', message: expect.stringContaining('10 MB') });
    expect(await adminCocktailList(api)).toEqual([added]);
  });

  describe('refuses an upload it cannot use with 400 VALIDATION_FAILED, naming each field', () => {
    it('no file and no alt text', async () => {
      const { api, authorization } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await api.put(`/admin/cocktails/${added.id}/photo`).set('Authorization', authorization).field('note', 'hello');

      expectValidationFailed(response, ['file', 'alt.bg', 'alt.en']);
    });

    it('a photo with no English alt text', async () => {
      const { api } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await uploadPhoto(api, added.id, await phonePhoto(), { alt: { bg: TARATOR_ALT.bg } });

      expectValidationFailed(response, ['alt.en']);
    });

    it('a blank Bulgarian alt text', async () => {
      const { api } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await uploadPhoto(api, added.id, await phonePhoto(), { alt: { bg: '  ', en: TARATOR_ALT.en } });

      expectValidationFailed(response, ['alt.bg']);
    });

    it('JSON instead of a form upload', async () => {
      const { api, authorization } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await api
        .put(`/admin/cocktails/${added.id}/photo`)
        .set('Authorization', authorization)
        .send({ file: 'photo.jpg', alt: TARATOR_ALT });

      expectValidationFailed(response, ['file', 'alt.bg', 'alt.en']);
    });

    it('the photo in a field of another name', async () => {
      const { api, authorization } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await api
        .put(`/admin/cocktails/${added.id}/photo`)
        .set('Authorization', authorization)
        .attach('image', await phonePhoto(), 'photo.jpg')
        .field('alt.bg', TARATOR_ALT.bg)
        .field('alt.en', TARATOR_ALT.en);

      expectValidationFailed(response, ['file']);
    });

    it('the photo in a field of another name, and no alt text', async () => {
      const { api, authorization } = await asAdmin();
      const added = await addCocktail(api, TARATOR);

      const response = await api
        .put(`/admin/cocktails/${added.id}/photo`)
        .set('Authorization', authorization)
        .attach('image', await phonePhoto(), 'photo.jpg');

      expectValidationFailed(response, ['file', 'alt.bg', 'alt.en']);
    });
  });

  it('answers an id no Cocktail has with 404 COCKTAIL_NOT_FOUND, keeping no file', async () => {
    const { api, storedPhotos } = await withStoredPhotos();

    const response = await uploadPhoto(api, 'no-such-cocktail', await phonePhoto());

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'COCKTAIL_NOT_FOUND', message: expect.any(String) });
    expect(await storedPhotos()).toEqual([]);
  });

  it('replaces a photo with a new file at a new path, and the old file is gone', async () => {
    const { api, storedPhotos } = await withStoredPhotos();
    const first = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const second = await givePhoto(api, first.id, await testImage({ width: 700, height: 700, format: 'png' }));

    expect(photoOf(second).path).not.toBe(photoOf(first).path);
    expect(photoOf(second)).toMatchObject({ width: 700, height: 700 });
    expectStatus(await fetchPhoto(api, photoOf(second)), 200);
    expectStatus(await fetchPhoto(api, photoOf(first)), 404);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(second))]);
  });

  it('replaces the photo of a featured Cocktail, which stays featured', async () => {
    const { api } = await asAdmin();
    const featured = await addFeaturedCocktail(api, TARATOR);

    const replaced = await givePhoto(api, featured.id);

    expect(replaced.featured).toBe(true);
    expect(photoOf(replaced).path).not.toBe(photoOf(featured).path);
  });
});

describe('PUT /admin/cocktails/:id/photo/alt', () => {
  it('changes only the alt text: the photo stays the same file', async () => {
    const { api, authorization } = await asAdmin();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);
    const alt = { bg: 'Зелен коктейл в чаша', en: 'A green cocktail in a glass' };

    const response = await api.put(`/admin/cocktails/${withPhoto.id}/photo/alt`).set('Authorization', authorization).send(alt);

    expectStatus(response, 200);
    expect(response.body).toEqual({ ...withPhoto, photo: { ...photoOf(withPhoto), alt } });
    expect(await adminCocktailList(api)).toEqual([response.body]);
  });

  it('refuses alt text it cannot keep with 400 VALIDATION_FAILED, naming each field', async () => {
    const { api, authorization } = await asAdmin();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const response = await api
      .put(`/admin/cocktails/${withPhoto.id}/photo/alt`)
      .set('Authorization', authorization)
      .send({ bg: ' ' });

    expectValidationFailed(response, ['bg', 'en']);
    expect(await adminCocktailList(api)).toEqual([withPhoto]);
  });

  it('answers a Classic cocktail, which has no photo, with 404 PHOTO_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api.put(`/admin/cocktails/${negroni.id}/photo/alt`).set('Authorization', authorization).send(TARATOR_ALT);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'PHOTO_NOT_FOUND', message: expect.any(String) });
  });

  it('answers an id no Cocktail has with 404 COCKTAIL_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.put('/admin/cocktails/no-such-cocktail/photo/alt').set('Authorization', authorization).send(TARATOR_ALT);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'COCKTAIL_NOT_FOUND', message: expect.any(String) });
  });
});

describe('DELETE /admin/cocktails/:id/photo', () => {
  it.each([false, true])('answers a Signature cocktail (featured: %s) with 409 SIGNATURE_WITHOUT_PHOTO: its photo stays, file and all', async (featured) => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const tarator = await addCocktail(api, { ...TARATOR, featured });

    const response = await api.delete(`/admin/cocktails/${tarator.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'SIGNATURE_WITHOUT_PHOTO', message: expect.stringContaining('photo') });
    expect(await adminCocktailList(api)).toEqual([tarator]);
    expectStatus(await fetchPhoto(api, photoOf(tarator)), 200);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(tarator))]);
  });

  it('answers a Classic cocktail, which has no photo, with 404 PHOTO_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, NEGRONI);

    const response = await api.delete(`/admin/cocktails/${negroni.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'PHOTO_NOT_FOUND', message: expect.any(String) });
  });
});

// A Signature cocktail's details and its photo, sent together in one form upload: how a new one comes, and how a
// Classic is made Signature (admin-cocktails.test.ts). Here, what becomes of the files.
describe('a photo sent with the details', () => {
  it('is kept and served once the new Signature cocktail is added', async () => {
    const { api, storedPhotos } = await withStoredPhotos();

    const response = await postCocktail(api, TARATOR, { image: await phonePhoto() });

    expectStatus(response, 201);
    expect(photoOf(response.body)).toMatchObject({ width: 1120, height: 747, alt: TARATOR_ALT });
    expectStatus(await fetchPhoto(api, photoOf(response.body)), 200);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(response.body))]);
  });

  it('that is no photo is answered 415 UNSUPPORTED_PHOTO, and nothing is added', async () => {
    const { api, storedPhotos } = await withStoredPhotos();

    const response = await postCocktail(api, TARATOR, { image: Buffer.from('not a photo at all'), filename: 'photo.webp', contentType: 'image/webp' });

    expectStatus(response, 415);
    expect(response.body).toEqual({ code: 'UNSUPPORTED_PHOTO', message: expect.stringContaining('JPEG, PNG or WebP') });
    expect(await adminCocktailList(api)).toEqual([]);
    expect(await storedPhotos()).toEqual([]);
  });

  it('with a Classic cocktail, or with a slug another has, leaves no file behind', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const tarator = await addCocktail(api, TARATOR);

    expectStatus(await formWithPhoto(api.post('/admin/cocktails').set('Authorization', authorization), NEGRONI), 409);
    expectStatus(await postCocktail(api, TARATOR), 409);

    expect(await storedPhotos()).toEqual([fileOf(photoOf(tarator))]);
  });

  it.each([
    ['a Classic cocktail', 'negroni', { ...NEGRONI, price: 1200 }, 409, 'CLASSIC_WITH_PHOTO'],
    ['a slug another has', 'tarator', { ...TARATOR, slug: NEGRONI.slug }, 409, 'DUPLICATE_SLUG'],
    ['details it cannot keep', 'tarator', { ...TARATOR, accentColour: 'gold' }, 400, 'VALIDATION_FAILED'],
  ])('in an edit refused for %s leaves no file behind, and the Cocktail as it was', async (_case, slug, details, status, code) => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const tarator = await addCocktail(api, TARATOR);
    const negroni = await addCocktail(api, NEGRONI);
    const edited = slug === tarator.slug ? tarator : negroni;

    const response = await formWithPhoto(api.put(`/admin/cocktails/${edited.id}`).set('Authorization', authorization), details);

    expectStatus(response, status);
    expect(response.body.code).toBe(code);
    expect(await adminCocktailList(api)).toEqual([tarator, negroni]);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(tarator))]);
  });

  it('in place of the one the Signature cocktail had: the old file is gone', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const before = await addCocktail(api, TARATOR);

    const response = await formWithPhoto(api.put(`/admin/cocktails/${before.id}`).set('Authorization', authorization), TARATOR);

    expectStatus(response, 200);
    expectStatus(await fetchPhoto(api, photoOf(before)), 404);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(response.body))]);
  });

  it('makes a Classic Signature, keeping the file; made Classic again, it lets the photo go, file and all', async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const negroni = await addCocktail(api, NEGRONI);
    const signature = { ...TARATOR, slug: NEGRONI.slug, name: NEGRONI.name };

    const made = await formWithPhoto(api.put(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), signature);
    expectStatus(made, 200);
    expect(await storedPhotos()).toEqual([fileOf(photoOf(made.body))]);

    const back = await api.put(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization).send(NEGRONI);

    expectStatus(back, 200);
    expect(back.body.photo).toBeNull();
    expectStatus(await fetchPhoto(api, photoOf(made.body)), 404);
    expect(await storedPhotos()).toEqual([]);
  });
});

describe('DELETE /admin/cocktails/:id', () => {
  it("removes the Cocktail's photo file too", async () => {
    const { api, authorization, storedPhotos } = await withStoredPhotos();
    const featured = await addFeaturedCocktail(api, TARATOR);

    expectStatus(await api.delete(`/admin/cocktails/${featured.id}`).set('Authorization', authorization), 204);

    expectStatus(await fetchPhoto(api, photoOf(featured)), 404);
    expect(await storedPhotos()).toEqual([]);
  });
});

// Removing a file the Cocktail no longer uses is tidying up after a change that is already saved. When the database
// refuses, the change still stands and is answered as usual; the file stays in the `photos` collection, used by
// nothing, and the backend logs it, so whoever runs the backend can remove it by hand.
describe('a file the database won’t remove', () => {
  it('replacing the photo still answers with the new one, and logs the old file left behind', async () => {
    const { api, stuck, logged } = await withStoredPhotos();
    const first = await givePhoto(api, (await addCocktail(api, TARATOR)).id);
    stuck(photoOf(first));

    const response = await uploadPhoto(api, first.id, await phonePhoto());

    expectStatus(response, 200);
    expect(photoOf(response.body).path).not.toBe(photoOf(first).path);
    expect(await adminCocktailList(api)).toEqual([response.body]);
    expect(logged).toEqual([expect.stringContaining(fileOf(photoOf(first)))]);
  });

  it('making a Signature cocktail Classic still answers with it, and logs the file left behind', async () => {
    const { api, authorization, stuck, logged } = await withStoredPhotos();
    const tarator = await addCocktail(api, TARATOR);
    stuck(photoOf(tarator));
    const classic = { ...NEGRONI, slug: TARATOR.slug, name: TARATOR.name };

    const response = await api.put(`/admin/cocktails/${tarator.id}`).set('Authorization', authorization).send(classic);

    expectStatus(response, 200);
    expect(response.body).toEqual({ id: tarator.id, ...classic, photo: null });
    expect(logged).toEqual([expect.stringContaining(fileOf(photoOf(tarator)))]);
  });

  it('deleting the Cocktail still answers 204, and logs the file left behind', async () => {
    const { api, authorization, stuck, logged } = await withStoredPhotos();
    const featured = await addFeaturedCocktail(api, TARATOR);
    stuck(photoOf(featured));

    const response = await api.delete(`/admin/cocktails/${featured.id}`).set('Authorization', authorization);

    expectStatus(response, 204);
    expect(await adminCocktailList(api)).toEqual([]);
    expect(logged).toEqual([expect.stringContaining(fileOf(photoOf(featured)))]);
  });
});

describe('GET /photos/:file', () => {
  it('answers a photo that is not there with the API’s own 404', async () => {
    const { api } = await asAdmin();

    const response = await api.get('/photos/3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp');

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'ROUTE_NOT_FOUND', message: expect.any(String) });
  });

  it('sends the photo’s length and its ETag, and answers a browser that has it already with 304 and no body', async () => {
    const { api } = await asAdmin();
    const photo = photoOf(await givePhoto(api, (await addCocktail(api, TARATOR)).id));

    const served = await fetchPhoto(api, photo);
    const again = await api.get(`/${photo.path}`).set('If-None-Match', served.headers['etag']!);

    expectStatus(served, 200);
    expect(Number(served.headers['content-length'])).toBe(served.body.length);
    expect(served.headers['etag']).toBe(`"${fileOf(photo)}"`);
    expectStatus(again, 304);
    expect(again.text ?? '').toBe('');
  });

  it('answers HEAD with the headers alone', async () => {
    const { api } = await asAdmin();
    const photo = photoOf(await givePhoto(api, (await addCocktail(api, TARATOR)).id));
    const served = await fetchPhoto(api, photo);

    const head = await api.head(`/${photo.path}`);

    expectStatus(head, 200);
    expect(head.headers['content-type']).toBe('image/webp');
    expect(head.headers['content-length']).toBe(served.headers['content-length']);
    expect(head.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it.each(['.hidden.webp', 'no-extension', 'a%2F..%2Fb.webp'])('answers a name no photo can have (%s) with the API’s own 404', async (file) => {
    const { api } = await asAdmin();

    const response = await api.get(`/photos/${file}`);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'ROUTE_NOT_FOUND', message: expect.any(String) });
  });

  it('serves nothing but GET: a photo can only be changed through the admin routes', async () => {
    const { api } = await asAdmin();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const response = await api.delete(`/${photoOf(withPhoto).path}`);

    expectStatus(response, 404);
    expectStatus(await fetchPhoto(api, photoOf(withPhoto)), 200);
  });
});

// The files are kept in the database, not on the backend's disk (#51): one document per file in the `photos`
// collection, named by the file, so the backend runs on a host with no disk of its own to keep.
describe('the photos collection', () => {
  it('keeps each photo as one document, named by its file: its type, its bytes, their size, and when it was kept', async () => {
    const { api, db } = await withStoredPhotos();
    const photo = photoOf(await givePhoto(api, (await addCocktail(api, TARATOR)).id));
    const served = await fetchPhoto(api, photo);

    const stored = await db.collection<StoredPhoto & { bytes: { length(): number } }>('photos').findOne({ _id: fileOf(photo) });

    expect(stored).toMatchObject({ _id: fileOf(photo), contentType: 'image/webp', size: served.body.length, createdAt: new Date(TEST_INSTANT) });
    expect(stored?.bytes.length()).toBe(served.body.length);
  });
});
