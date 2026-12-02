// The one-off move of the photos from the folder the backend used to keep them in (PHOTOS_DIR) into the database's
// `photos` collection, where MongoPhotoStore keeps them now (#51). Run by `npm run migrate-photos` (see
// src/scripts/migrate-photos.ts).
//
// Like the scripts, this sits outside the four layers: a tool run by hand, which reads a folder and writes the
// collection's documents as MongoPhotoStore writes them (photo-file-document.ts). Each file keeps its name, so every
// Cocktail and Special night that points at a photo finds it under the same name, at the same address.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { MongoServerError, type Collection, type Db } from 'mongodb';
import { isPhotoFileName } from '../domain/shared/photo.ts';
import { PHOTOS_COLLECTION, toPhotoFileDocument, type PhotoFileDocument } from '../infrastructure/mongo/photo-file-document.ts';
import { contentTypeOf } from '../infrastructure/photos/ready-for-the-site.ts';

/** A file of the folder that wasn't imported, and why. */
export interface SkippedFile {
  readonly file: string;
  readonly reason: string;
}

/** A photo that something points at, by the name it points at, and what points at it. */
export interface MissingPhoto {
  readonly file: string;
  readonly usedBy: string;
}

/** What a migration did, and what it found once it was done. */
export interface MigrationReport {
  /** The files it imported, by name. */
  readonly imported: readonly string[];
  /** The files it left: already in the collection (from an earlier run), or not a photo. */
  readonly skipped: readonly SkippedFile[];
  /** Photos a Cocktail or a Special night points at that are not in the collection: the site shows them broken. */
  readonly missing: readonly MissingPhoto[];
  /** Photos in the collection that nothing points at: safe to remove by hand. */
  readonly unused: readonly string[];
}

/** MongoDB's code for a write refused because a document with that `_id` is already there. */
const DUPLICATE_KEY = 11000;

/**
 * Imports every photo of `folder` into the `photos` collection of `db`, under the same name, then checks the
 * collection against the photos the database points at. It can be run again: a name already in the collection is
 * skipped, never written over, so a second run imports nothing and changes nothing.
 *
 * A file is imported when its name is one a photo can have (isPhotoFileName) and its bytes are a JPEG, PNG or WebP
 * image; anything else in the folder (a hidden file, a folder, a stray text file) is skipped and reported. A file is
 * imported as it is, byte for byte: the backend made it ready for the site when it was uploaded.
 */
export async function migratePhotos({ db, folder }: { readonly db: Db; readonly folder: string }): Promise<MigrationReport> {
  const photos = db.collection<PhotoFileDocument>(PHOTOS_COLLECTION);
  const imported: string[] = [];
  const skipped: SkippedFile[] = [];
  const stored = new Set(await storedNames(db));

  const entries = (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const file = entry.name;
    const refusal = refusalOf({ entry, stored });
    if (refusal !== null) {
      skipped.push({ file, reason: refusal });
      continue;
    }
    const path = join(folder, file);
    const bytes = await readFile(path);
    const contentType = await contentTypeOf(bytes);
    if (contentType === null) {
      skipped.push({ file, reason: 'not a JPEG, PNG or WebP image' });
      continue;
    }
    // The file's own date, so the photo keeps the day it was uploaded.
    const createdAt = (await stat(path)).mtime;
    if (await insertedNew(photos, toPhotoFileDocument({ file, contentType, bytes, createdAt }))) imported.push(file);
    else skipped.push({ file, reason: 'already in the database' });
  }

  return { imported, skipped, ...(await checked(db)) };
}

/** Why `entry` is not imported before its bytes are read, or null when it may be. */
function refusalOf({ entry, stored }: { readonly entry: { name: string; isFile(): boolean }; readonly stored: ReadonlySet<string> }): string | null {
  if (!entry.isFile()) return 'not a file';
  if (!isPhotoFileName(entry.name)) return 'not a photo’s file name';
  if (stored.has(entry.name)) return 'already in the database';
  return null;
}

/** Inserts the document; false, and nothing written, when one of that name is there already. */
async function insertedNew(photos: Collection<PhotoFileDocument>, document: PhotoFileDocument): Promise<boolean> {
  try {
    await photos.insertOne(document);
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === DUPLICATE_KEY) return false;
    throw error;
  }
}

/** The names of the photos in the `photos` collection, without their bytes. */
async function storedNames(db: Db): Promise<string[]> {
  const documents = await db.collection<PhotoFileDocument>(PHOTOS_COLLECTION).find({}, { projection: { _id: 1 } }).toArray();
  return documents.map((document) => document._id);
}

/** The photos the database points at that it doesn't have, and the ones it has that nothing points at. */
async function checked(db: Db): Promise<Pick<MigrationReport, 'missing' | 'unused'>> {
  const used = await usedPhotos(db);
  const stored = new Set(await storedNames(db));
  const usedNames = new Set(used.map((photo) => photo.file));
  return {
    missing: used.filter((photo) => !stored.has(photo.file)),
    unused: [...stored].filter((file) => !usedNames.has(file)).sort(),
  };
}

/** Every photo the database points at: each Cocktail's photo, and each Special night's Banner. */
async function usedPhotos(db: Db): Promise<MissingPhoto[]> {
  // Read as plain documents, by their fields alone, so a document that a stricter rule would refuse is still checked.
  const cocktails = await db
    .collection<{ _id: string; slug?: string; photo?: { file?: unknown } | null }>('cocktails')
    .find({ 'photo.file': { $type: 'string' } }, { projection: { slug: 1, 'photo.file': 1 } })
    .toArray();
  const nights = await db
    .collection<{ _id: string; title?: { en?: string }; banner?: { file?: unknown } }>('specialNights')
    .find({ 'banner.file': { $type: 'string' } }, { projection: { title: 1, 'banner.file': 1 } })
    .toArray();
  return [
    ...cocktails.map((cocktail) => ({ file: String(cocktail.photo?.file), usedBy: `the cocktail "${cocktail.slug ?? cocktail._id}"` })),
    ...nights.map((night) => ({ file: String(night.banner?.file), usedBy: `the Banner of the special night "${night.title?.en ?? night._id}"` })),
  ];
}
