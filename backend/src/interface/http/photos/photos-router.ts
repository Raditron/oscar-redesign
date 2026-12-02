import { Router } from 'express';
import type { PhotoStore } from '../../../application/ports/photo-store.ts';
import { isPhotoFileName } from '../../../domain/shared/photo.ts';

/** Where photos are served, from the backend's root. A photo's `path` in the cocktail JSON starts with it. */
export const PHOTOS_PATH = 'photos';

/** A year, in seconds: as long as a browser may keep a photo. */
const A_YEAR = 365 * 24 * 60 * 60;

/**
 * GET /photos/<file>: the kept photos, for anyone, as the site's <img> tags ask for them. It reads straight from the
 * PhotoStore, with no service in between: handing over a file's bytes is no use case, and changes nothing.
 *
 * A file's name is never reused (each upload gets a new one), so its content never changes: browsers, and any cache
 * on the way, may keep it for a year without asking again (`immutable`). A return visit loads the photos from the
 * browser's own storage. For the same reason the name is the file's ETag: one that asks again anyway, with
 * If-None-Match, gets a 304 with no body. `nosniff` makes a browser take the file as the image type it is sent as,
 * never as anything it might guess from the bytes. A name that isn't there, one that can't be a photo's (looked for
 * nowhere) and any method but GET and HEAD go on to the API's own 404.
 */
export function photosRouter(photos: Pick<PhotoStore, 'find'>): Router {
  const router = Router();
  router.get(`/${PHOTOS_PATH}/:file`, async (request, response, next) => {
    const { file } = request.params;
    const photo = isPhotoFileName(file) ? await photos.find(file) : null;
    if (photo === null) {
      next();
      return;
    }
    response.set({
      'Content-Type': photo.contentType,
      'Cache-Control': `public, max-age=${A_YEAR}, immutable`,
      ETag: `"${photo.file}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    // send() sets Content-Length, answers a HEAD without the body, and a matching If-None-Match with 304.
    response.send(Buffer.from(photo.bytes.buffer, photo.bytes.byteOffset, photo.bytes.byteLength));
  });
  return router;
}
