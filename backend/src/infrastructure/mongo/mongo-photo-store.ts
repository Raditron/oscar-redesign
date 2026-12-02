import { randomUUID } from 'node:crypto';
import type { Collection, Db } from 'mongodb';
import type { Clock } from '../../application/ports/clock.ts';
import type { KeptPhoto, PhotoFile, PhotoStore } from '../../application/ports/photo-store.ts';
import { readyForTheSite, WEBP } from '../photos/ready-for-the-site.ts';
import { PHOTOS_COLLECTION, toPhotoFile, toPhotoFileDocument, type PhotoFileDocument } from './photo-file-document.ts';

/**
 * Adapter: the PhotoStore, as WebP files kept in MongoDB's `photos` collection, one document per file (see
 * photo-file-document.ts), which the HTTP layer serves at /photos/<file>. sharp makes each upload ready for the site
 * (see ready-for-the-site.ts). The backend keeps nothing on its own disk, so it runs on a host that has none to keep,
 * and the photos are backed up with the rest of the database.
 *
 * Each photo gets a random name that is never reused, so a file's content never changes, and the site's browsers can
 * keep one for a year without asking again.
 *
 * How wide a photo is kept depends on where the site shows it, so each store is made for one use, with its own
 * `maxWidth`: the composition root makes one for Cocktails' photos and one for Special nights' Banners, both in the
 * same collection. The PhotoStore port knows nothing of widths.
 */
export class MongoPhotoStore implements PhotoStore {
  private readonly collection: Collection<PhotoFileDocument>;
  private readonly maxWidth: number;
  private readonly clock: Clock;
  private readonly log: ErrorLog;

  constructor({ db, maxWidth, clock, log }: MongoPhotoStoreOptions) {
    this.collection = db.collection<PhotoFileDocument>(PHOTOS_COLLECTION);
    this.maxWidth = maxWidth;
    this.clock = clock;
    this.log = log;
  }

  async keep(upload: Uint8Array): Promise<KeptPhoto> {
    const ready = await readyForTheSite({ upload, maxWidth: this.maxWidth });
    const file = `${randomUUID()}.webp`;
    // insertOne fails rather than write over a file that is already there (the `_id` is unique), which a new random
    // name never is.
    await this.collection.insertOne(toPhotoFileDocument({ file, contentType: WEBP, bytes: ready.bytes, createdAt: this.clock.now() }));
    return { file, width: ready.width, height: ready.height };
  }

  async copy(file: string): Promise<string> {
    const original = await this.collection.findOne({ _id: file });
    if (original === null) throw new Error(`There is no photo ${file} to copy.`);
    const copied = `${randomUUID()}.${file.split('.').pop()}`;
    await this.collection.insertOne({ ...original, _id: copied, createdAt: this.clock.now() });
    return copied;
  }

  async discard(file: string): Promise<void> {
    try {
      // A file that is already gone is no error: deleteOne deletes none.
      await this.collection.deleteOne({ _id: file });
    } catch (error) {
      // The database refused, or couldn't be reached. The change that let go of the file stands; the file stays, used
      // by nothing, and is logged so whoever runs the backend can remove it by hand (`npm run migrate-photos` lists it).
      const message = `Could not remove the photo file ${file}. Nothing uses it: it can be removed from the photos collection by hand.`;
      this.log.error(message, error);
    }
  }

  async find(file: string): Promise<PhotoFile | null> {
    const document = await this.collection.findOne({ _id: file });
    return document === null ? null : toPhotoFile(document);
  }
}

/**
 * Where the store reports a file it couldn't remove. The composition root hands it the backend's Logger, which has
 * this shape; it is declared here because infrastructure never imports the interface layer, where the Logger is.
 */
export interface ErrorLog {
  error(message: string, error: unknown): void;
}

/** What a MongoPhotoStore is made with, passed in as one object. */
export interface MongoPhotoStoreOptions {
  readonly db: Db;
  /** The widest a photo is kept, in pixels; a wider upload is shrunk to it. */
  readonly maxWidth: number;
  /** When each file is kept, for its `createdAt`. */
  readonly clock: Clock;
  readonly log: ErrorLog;
}
