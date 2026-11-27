// Seam: the HTTP API of the fully composed backend, the photos folder it keeps, and what it logs. An Admin gives a
// Cocktail its photo with a form upload (PUT /admin/cocktails/:id/photo: the file, and its alt text in both
// languages), changes the alt text alone (PUT …/photo/alt), and takes the photo away (DELETE …/photo). The backend
// makes every upload ready for the site (WebP, at most 1120 px wide, upright, with no EXIF or GPS data) and serves it
// to anyone at the photo's path, which never changes content. A featured Cocktail always has a photo.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addCocktail,
  addFeaturedCocktail,
  adminCocktailList,
  givePhoto,
  TARATOR,
  TARATOR_ALT,
  uploadPhoto,
  type AdminCocktail,
} from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import { describeImage, phonePhoto, testImage } from '../support/images.ts';
import { asAdmin, freshPhotosFolder, type TestApi } from '../support/test-backend.ts';

/**
 * A backend whose photos folder the test can look into, an Admin's Authorization header for it, and what the backend
 * logs. `stuck(photo)` makes the photo's file one the disk won't remove: a folder in its place, which removing a file
 * refuses on every system, as a disk refusing (a file held open, no permission) would.
 */
async function withPhotosFolder() {
  const folder = freshPhotosFolder();
  const logged: string[] = [];
  const logger = { error: (message: string) => void logged.push(message) };
  const { api, authorization } = await asAdmin({ env: { PHOTOS_DIR: folder }, logger });
  const stuck = (photo: { path: string }) => {
    rmSync(join(folder, fileOf(photo)));
    mkdirSync(join(folder, fileOf(photo)));
  };
  return { api, authorization, filesInFolder: () => readdirSync(folder), stuck, logged };
}

/** The photo's file in the photos folder: GET /photos/<file> serves <file> from PHOTOS_DIR, under the same name. */
const fileOf = (photo: { path: string }) => photo.path.replace(/^photos\//, '');

/** GET the photo as a guest's browser does: from its path, with no token. */
const fetchPhoto = (api: TestApi, photo: { path: string }) => api.get(`/${photo.path}`).buffer(true);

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
    const { api, filesInFolder } = await withPhotosFolder();
    const added = await addCocktail(api, TARATOR);

    const response = await uploadPhoto(api, added.id, await image(), { filename, contentType });

    expectStatus(response, 415);
    expect(response.body).toEqual({ code: 'UNSUPPORTED_PHOTO', message: expect.stringContaining('JPEG, PNG or WebP') });
    expect(await adminCocktailList(api)).toEqual([added]);
    expect(filesInFolder()).toEqual([]);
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
    const { api, filesInFolder } = await withPhotosFolder();

    const response = await uploadPhoto(api, 'no-such-cocktail', await phonePhoto());

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'COCKTAIL_NOT_FOUND', message: expect.any(String) });
    expect(filesInFolder()).toEqual([]);
  });

  it('replaces a photo with a new file at a new path, and the old file is gone', async () => {
    const { api, filesInFolder } = await withPhotosFolder();
    const first = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const second = await givePhoto(api, first.id, await testImage({ width: 700, height: 700, format: 'png' }));

    expect(photoOf(second).path).not.toBe(photoOf(first).path);
    expect(photoOf(second)).toMatchObject({ width: 700, height: 700 });
    expectStatus(await fetchPhoto(api, photoOf(second)), 200);
    expectStatus(await fetchPhoto(api, photoOf(first)), 404);
    expect(filesInFolder()).toEqual([fileOf(photoOf(second))]);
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

  it('answers a Cocktail with no photo with 404 PHOTO_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await api.put(`/admin/cocktails/${added.id}/photo/alt`).set('Authorization', authorization).send(TARATOR_ALT);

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
  it('takes the photo away, with its alt text and its file, and answers with the Cocktail', async () => {
    const { api, authorization, filesInFolder } = await withPhotosFolder();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const response = await api.delete(`/admin/cocktails/${withPhoto.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual({ ...withPhoto, photo: null });
    expectStatus(await fetchPhoto(api, photoOf(withPhoto)), 404);
    expect(filesInFolder()).toEqual([]);
  });

  it('answers a featured Cocktail with 409 FEATURED_WITHOUT_PHOTO, and its photo stays', async () => {
    const { api, authorization } = await asAdmin();
    const featured = await addFeaturedCocktail(api, TARATOR);

    const response = await api.delete(`/admin/cocktails/${featured.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 409);
    expect(response.body).toEqual({ code: 'FEATURED_WITHOUT_PHOTO', message: expect.stringContaining('carousel') });
    expect(await adminCocktailList(api)).toEqual([featured]);
    expectStatus(await fetchPhoto(api, photoOf(featured)), 200);
  });

  it('answers a Cocktail with no photo with 404 PHOTO_NOT_FOUND', async () => {
    const { api, authorization } = await asAdmin();
    const added = await addCocktail(api, TARATOR);

    const response = await api.delete(`/admin/cocktails/${added.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 404);
    expect(response.body).toEqual({ code: 'PHOTO_NOT_FOUND', message: expect.any(String) });
  });
});

describe('DELETE /admin/cocktails/:id', () => {
  it("removes the Cocktail's photo file too", async () => {
    const { api, authorization, filesInFolder } = await withPhotosFolder();
    const featured = await addFeaturedCocktail(api, TARATOR);

    expectStatus(await api.delete(`/admin/cocktails/${featured.id}`).set('Authorization', authorization), 204);

    expectStatus(await fetchPhoto(api, photoOf(featured)), 404);
    expect(filesInFolder()).toEqual([]);
  });
});

// Removing a file the Cocktail no longer uses is tidying up after a change that is already saved. When the disk
// refuses, the change still stands and is answered as usual; the file stays in the folder, used by nothing, and the
// backend logs it, so whoever runs the host can remove it by hand.
describe('a file the disk won’t remove', () => {
  it('replacing the photo still answers with the new one, and logs the old file left behind', async () => {
    const { api, stuck, logged } = await withPhotosFolder();
    const first = await givePhoto(api, (await addCocktail(api, TARATOR)).id);
    stuck(photoOf(first));

    const response = await uploadPhoto(api, first.id, await phonePhoto());

    expectStatus(response, 200);
    expect(photoOf(response.body).path).not.toBe(photoOf(first).path);
    expect(await adminCocktailList(api)).toEqual([response.body]);
    expect(logged).toEqual([expect.stringContaining(fileOf(photoOf(first)))]);
  });

  it('taking the photo away still answers with the Cocktail, and logs the file left behind', async () => {
    const { api, authorization, stuck, logged } = await withPhotosFolder();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);
    stuck(photoOf(withPhoto));

    const response = await api.delete(`/admin/cocktails/${withPhoto.id}/photo`).set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual({ ...withPhoto, photo: null });
    expect(logged).toEqual([expect.stringContaining(fileOf(photoOf(withPhoto)))]);
  });

  it('deleting the Cocktail still answers 204, and logs the file left behind', async () => {
    const { api, authorization, stuck, logged } = await withPhotosFolder();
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

  it('serves nothing but GET: a photo can only be changed through the admin routes', async () => {
    const { api } = await asAdmin();
    const withPhoto = await givePhoto(api, (await addCocktail(api, TARATOR)).id);

    const response = await api.delete(`/${photoOf(withPhoto).path}`);

    expectStatus(response, 404);
    expectStatus(await fetchPhoto(api, photoOf(withPhoto)), 200);
  });
});
