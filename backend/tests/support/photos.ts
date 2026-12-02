// Photos for the tests, a Cocktail's photo and a Special night's Banner alike: sent in a form upload as the admin panel
// sends one, given back as the API gives one, and looked for in the `photos` collection a backend keeps them in.
import type { Collection, Db, Filter } from 'mongodb';
import type { Test } from 'supertest';
import { asAdmin, freshDatabase, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** A photo as the API gives it: a Cocktail's photo, a Special night's Banner. */
export interface PhotoJson {
  readonly path: string;
  readonly width: number;
  readonly height: number;
  readonly alt: LocalizedTextJson;
}

/** A photo as a test sends it in a form upload, as the browser would: each part its kind's own unless given. */
export interface SentPhoto {
  /** The photo's bytes; a small JPEG of its kind unless given. */
  readonly image?: Buffer;
  /** The alt text sent with it; its kind's own unless given. Either language may be left out to test that. */
  readonly alt?: Partial<LocalizedTextJson>;
  /** The file's name and type as the browser sends them; a JPEG's unless given. Neither is trusted. */
  readonly filename?: string;
  readonly contentType?: string;
}

/** A photo to send, with its bytes and alt text settled (each kind's helper fills in its own). */
export type PhotoToSend = SentPhoto & { readonly image: Buffer; readonly alt: Partial<LocalizedTextJson> };

/**
 * Attaches the photo to a form upload: its bytes in `file`, as a JPEG named photo.jpg unless given, and its alt text in
 * `alt.bg` and `alt.en`, leaving out a language `alt` leaves out.
 */
export function attachPhoto(request: Test, { image, alt, filename = 'photo.jpg', contentType = 'image/jpeg' }: PhotoToSend): Test {
  let form = request.attach('file', image, { filename, contentType });
  if (alt.bg !== undefined) form = form.field('alt.bg', alt.bg);
  if (alt.en !== undefined) form = form.field('alt.en', alt.en);
  return form;
}

/**
 * Sends details with a photo, as the admin panel does: a form upload, the details as JSON text in `details` (sent as
 * they are when given as text), then the photo as attachPhoto attaches it.
 */
export function withDetails(request: Test, details: object | string, photo: PhotoToSend): Test {
  return attachPhoto(request.field('details', typeof details === 'string' ? details : JSON.stringify(details)), photo);
}

/** A photo's file as the backend keeps it in the `photos` collection: named by its `_id`. */
export interface StoredPhoto {
  readonly _id: string;
  readonly contentType: string;
  readonly size: number;
  readonly createdAt: Date;
}

/**
 * A backend whose `photos` collection the test can look into (its files by name, in order, with `storedPhotos`), its
 * database, an Admin's Authorization header for it, and what the backend logs. `stuck(photo)` makes the photo's file
 * one the database won't remove: from then on, deleting it fails, as a database that can't be reached would.
 */
export async function withStoredPhotos() {
  const db = await freshDatabase();
  const refused = new Set<string>();
  const logged: string[] = [];
  const logger = { error: (message: string) => void logged.push(message) };
  const { api, authorization } = await asAdmin({ db: refusingToRemove(db, refused), logger });
  const photos = db.collection<StoredPhoto>('photos');
  const storedPhotos = async () => (await photos.find({}, { projection: { _id: 1 } }).toArray()).map(({ _id }) => _id).sort();
  const stuck = (photo: { path: string }) => void refused.add(fileOf(photo));
  return { api, authorization, db, storedPhotos, stuck, logged };
}

/**
 * `db` as the backend is given it, except that its `photos` collection refuses to delete a file named in `refused`,
 * throwing as the driver does when a write fails. Everything else goes to `db` as it is.
 */
function refusingToRemove(db: Db, refused: ReadonlySet<string>): Db {
  const photos = (collection: Collection<{ _id: string }>) =>
    new Proxy(collection, {
      get(target, key) {
        if (key === 'deleteOne') {
          return async (filter: Filter<{ _id: string }>) => {
            const file = String(filter._id);
            if (refused.has(file)) throw new Error(`The database refused to delete ${file}.`);
            return target.deleteOne(filter);
          };
        }
        const value: unknown = Reflect.get(target, key, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  return new Proxy(db, {
    get(target, key) {
      if (key === 'collection') {
        return (name: string, ...rest: unknown[]) => {
          const collection = (target.collection as (...args: unknown[]) => Collection<{ _id: string }>)(name, ...rest);
          return name === 'photos' ? photos(collection) : collection;
        };
      }
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** The photo's file name: GET /photos/<file> serves the stored photo whose `_id` is <file>. */
export const fileOf = (photo: { path: string }) => photo.path.replace(/^photos\//, '');

/** GET the photo as a guest's browser does: from its path, with no token. */
export const fetchPhoto = (api: TestApi, photo: { path: string }) => api.get(`/${photo.path}`).buffer(true);
