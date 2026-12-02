// Seam: migratePhotos, the move of the photos from the folder the backend used to keep them in (PHOTOS_DIR) into the
// database's `photos` collection (#51), checked on a fully composed backend and its database: what the migration
// reports, and what the backend serves afterwards. A database "from before the move" is made here the way it was:
// Cocktails and Special nights that point at photos, whose files are in a folder and not in the collection. What the
// command line adds (its options, its output, its exit code) is checked in tests/scripts/migrate-photos.test.ts.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { migratePhotos } from '../../src/migrations/photos-from-folder.ts';
import { addCocktail, TARATOR } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { testImage } from '../support/images.ts';
import { fetchPhoto, fileOf, withStoredPhotos } from '../support/photos.ts';
import { addSpecialNight } from '../support/special-nights.ts';
import type { TestApi } from '../support/test-backend.ts';

/** An empty folder of the test's own, removed with everything in it when the test ends. */
function freshFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'oscar-photos-'));
  onTestFinished(() => rm(folder, { recursive: true, force: true, maxRetries: 10 }));
  return folder;
}

/**
 * A backend as it was before the move: a Signature cocktail and a Special night, each pointing at its photo, whose
 * files are in `folder` (the old PHOTOS_DIR) and not in the database. Returns the two photos' file names too.
 */
async function backendFromBeforeTheMove() {
  const backend = await withStoredPhotos();
  const { api, db } = backend;
  const folder = freshFolder();
  const cocktailPhoto = (await addCocktail(api, TARATOR)).photo!;
  const banner = (await addSpecialNight(api)).banner;
  for (const photo of [cocktailPhoto, banner]) {
    writeFileSync(join(folder, fileOf(photo)), (await fetchPhoto(api, photo)).body);
    await db.collection<{ _id: string }>('photos').deleteOne({ _id: fileOf(photo) });
  }
  return { ...backend, folder, cocktailPhoto, banner, files: [fileOf(cocktailPhoto), fileOf(banner)].sort() };
}

/** The photo's bytes as the backend serves it, failing the test unless it is served. */
async function served(api: TestApi, photo: { path: string }): Promise<Buffer> {
  const response = await fetchPhoto(api, photo);
  expectStatus(response, 200);
  return response.body;
}

describe('migratePhotos', () => {
  it('imports every photo of the folder under the same name, so each is served again at the same path, byte for byte', async () => {
    const { api, db, folder, cocktailPhoto, banner, files, storedPhotos } = await backendFromBeforeTheMove();
    expectStatus(await fetchPhoto(api, cocktailPhoto), 404);

    const report = await migratePhotos({ db, folder });

    expect(report).toEqual({ imported: files, skipped: [], missing: [], unused: [] });
    expect(await storedPhotos()).toEqual(files);
    expect(await served(api, cocktailPhoto)).toEqual(readFileSync(join(folder, fileOf(cocktailPhoto))));
    expect((await served(api, banner)).length).toBeGreaterThan(0);
  });

  it('can be run again: a second run skips every photo already there, and changes nothing', async () => {
    const { db, folder, files, storedPhotos } = await backendFromBeforeTheMove();
    await migratePhotos({ db, folder });
    const before = await db.collection('photos').find().sort({ _id: 1 }).toArray();

    const again = await migratePhotos({ db, folder });

    expect(again.imported).toEqual([]);
    expect(again.skipped).toEqual(files.map((file) => ({ file, reason: 'already in the database' })));
    expect(await storedPhotos()).toEqual(files);
    expect(await db.collection('photos').find().sort({ _id: 1 }).toArray()).toEqual(before);
  });

  it('keeps the type the file’s bytes are, and its size', async () => {
    const { db } = await withStoredPhotos();
    const folder = freshFolder();
    const jpeg = await testImage({ width: 40, height: 30, format: 'jpeg' });
    writeFileSync(join(folder, 'old-photo.jpg'), jpeg);

    await migratePhotos({ db, folder });

    expect(await db.collection('photos').findOne({ _id: 'old-photo.jpg' as never })).toMatchObject({
      contentType: 'image/jpeg',
      size: jpeg.length,
    });
  });

  it('skips what is no photo, saying why: a hidden file, a folder, a file that is no image', async () => {
    const { db, storedPhotos } = await withStoredPhotos();
    const folder = freshFolder();
    writeFileSync(join(folder, '.write-check-1234'), '');
    writeFileSync(join(folder, 'notes.txt'), 'not an image');
    mkdirSync(join(folder, 'old'));

    const report = await migratePhotos({ db, folder });

    expect(report.imported).toEqual([]);
    expect(report.skipped).toEqual([
      { file: '.write-check-1234', reason: 'not a photo’s file name' },
      { file: 'notes.txt', reason: 'not a JPEG, PNG or WebP image' },
      { file: 'old', reason: 'not a file' },
    ]);
    expect(await storedPhotos()).toEqual([]);
  });

  it('reports each photo the database points at that is in neither the folder nor the database, with what points at it', async () => {
    const { db, folder, cocktailPhoto, banner } = await backendFromBeforeTheMove();
    await rm(join(folder, fileOf(cocktailPhoto)));
    await rm(join(folder, fileOf(banner)));

    const report = await migratePhotos({ db, folder });

    expect(report.missing).toEqual([
      { file: fileOf(cocktailPhoto), usedBy: `the cocktail "${TARATOR.slug}"` },
      { file: fileOf(banner), usedBy: expect.stringMatching(/^the Banner of the special night "/) },
    ]);
  });

  it('reports each photo in the database that nothing points at, and leaves it there', async () => {
    const { db, folder, files, storedPhotos } = await backendFromBeforeTheMove();
    const leftOver = '0f0f0f0f-0000-4000-8000-000000000000.webp';
    writeFileSync(join(folder, leftOver), await testImage({ width: 20, height: 20, format: 'webp' }));

    const report = await migratePhotos({ db, folder });

    expect(report.unused).toEqual([leftOver]);
    expect(await storedPhotos()).toEqual([...files, leftOver].sort());
  });
});
