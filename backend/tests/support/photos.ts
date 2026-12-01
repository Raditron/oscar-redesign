// Photos for the tests, a Cocktail's photo and a Special night's Banner alike: sent in a form upload as the admin panel
// sends one, given back as the API gives one, and looked for in the photos folder a backend keeps them in.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Test } from 'supertest';
import { asAdmin, freshPhotosFolder, type LocalizedTextJson, type TestApi } from './test-backend.ts';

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

/**
 * A backend whose photos folder the test can look into (its files by name, in order), an Admin's Authorization header
 * for it, and what the backend logs. `stuck(photo)` makes the photo's file one the disk won't remove: a folder in its
 * place, which removing a file refuses on every system, as a disk refusing (a file held open, no permission) would.
 */
export async function withPhotosFolder() {
  const folder = freshPhotosFolder();
  const logged: string[] = [];
  const logger = { error: (message: string) => void logged.push(message) };
  const { api, authorization } = await asAdmin({ env: { PHOTOS_DIR: folder }, logger });
  const stuck = (photo: { path: string }) => {
    rmSync(join(folder, fileOf(photo)));
    mkdirSync(join(folder, fileOf(photo)));
  };
  return { api, authorization, filesInFolder: () => readdirSync(folder).sort(), stuck, logged };
}

/** The photo's file in the photos folder: GET /photos/<file> serves <file> from PHOTOS_DIR, under the same name. */
export const fileOf = (photo: { path: string }) => photo.path.replace(/^photos\//, '');

/** GET the photo as a guest's browser does: from its path, with no token. */
export const fetchPhoto = (api: TestApi, photo: { path: string }) => api.get(`/${photo.path}`).buffer(true);
