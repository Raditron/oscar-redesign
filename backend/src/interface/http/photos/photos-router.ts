import express, { Router } from 'express';

/** Where photos are served, from the backend's root. A photo's `path` in the cocktail JSON starts with it. */
export const PHOTOS_PATH = 'photos';

/**
 * GET /photos/<file>: the photos in the photos folder, for anyone, as the site's <img> tags ask for them.
 *
 * A file's name is never reused (each upload gets a new one), so its content never changes: browsers, and any cache
 * on the way, may keep it for a year without asking again (`immutable`). A return visit loads the photos from the
 * browser's own storage. `nosniff` makes a browser take the file as the image type it is sent as, never as anything
 * it might guess from the bytes. A name that isn't there, a hidden file and any method but GET and HEAD go on to the
 * API's own 404.
 */
export function photosRouter(folder: string): Router {
  const router = Router();
  router.use(
    `/${PHOTOS_PATH}`,
    express.static(folder, {
      immutable: true,
      maxAge: '365d',
      index: false,
      redirect: false,
      dotfiles: 'ignore',
      setHeaders: (response) => {
        response.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );
  return router;
}
