import { Router, type Request, type Response } from 'express';
import type { SpecialNightChange, SpecialNightService } from '../../../application/special-nights/special-night-service.ts';
import { readDetailsUpload, readJsonOrUpload } from '../photos/photo-upload.ts';
import { parseBody } from '../validation.ts';
import { SpecialNightBody, SpecialNightUploadBody } from './special-night-body.ts';
import { adminSpecialNightJson, guestSpecialNightJson } from './special-night-json.ts';

/** A night as one Save of the admin form sends it: with a new Banner, a form upload; keeping its own, JSON. */
const readNight = (request: Request, response: Response): Promise<Omit<SpecialNightChange, 'id'>> =>
  readJsonOrUpload(request, response, { json: SpecialNightBody, upload: SpecialNightUploadBody });

/**
 * Every route for Special nights: the admin panel's, its preview of any night (#50), and the one guests read (#49).
 * Each handler (a controller) does only HTTP: read the request, call one use case, write the answer. It has no rules of
 * its own and catches no errors: whatever a use case throws (an unknown id, a Banner taken away) goes to the error
 * handler, which answers it in the shared format.
 *
 * Who may call them is decided by their path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function specialNightsRouter(nights: SpecialNightService): Router {
  const router = Router();

  // The night that is On, or null while none is: an answer, not an error (a 404 would read as a wrong address, and the
  // menu page asks on every load, whether a night is on or not).
  router.get('/public/special-night', async (_request, response) => {
    const on = await nights.onForGuests();
    response.json(on === undefined ? null : guestSpecialNightJson(on));
  });

  router.get('/admin/special-nights', async (_request, response) => {
    const listed = await nights.listForAdmin();
    response.json(listed.map(adminSpecialNightJson));
  });

  // Any night, on or off, in the very shape guests read the one that is On: the menu page reads it to preview the night
  // for an Admin (#50). Under /admin, so only an Admin sees a night guests can't; it only reads, so it never changes
  // which night is On.
  router.get('/admin/special-nights/:id/preview', async (request, response) => {
    response.json(guestSpecialNightJson(await nights.previewForGuests(request.params.id)));
  });

  // A new night comes with its Banner, in one form upload: there is no night without one, so anything else is read as
  // a form that holds nothing, and every field, the Banner's file included, is named as missing.
  router.post('/admin/special-nights', async (request, response) => {
    const added = await nights.add(parseBody(SpecialNightUploadBody, await readDetailsUpload(request, response)));
    response.status(201).json(adminSpecialNightJson(added));
  });

  router.put('/admin/special-nights/:id', async (request, response) => {
    const edited = await nights.edit({ id: request.params.id, ...(await readNight(request, response)) });
    response.json(adminSpecialNightJson(edited));
  });

  router.delete('/admin/special-nights/:id', async (request, response) => {
    await nights.delete(request.params.id);
    response.status(204).end();
  });

  // POST: it adds a night, the copy, and answers with it as the add does.
  router.post('/admin/special-nights/:id/duplicate', async (request, response) => {
    const copy = await nights.duplicate(request.params.id);
    response.status(201).json(adminSpecialNightJson(copy));
  });

  // POST, not PATCH (CORS allows GET, POST, PUT and DELETE): it makes this night the one that is On, in place of any
  // other, and answers with nothing; the admin panel reads the list again, which says which night is on.
  router.post('/admin/special-nights/:id/on', async (request, response) => {
    await nights.switchOn(request.params.id);
    response.status(204).end();
  });

  // Only while it is the night that is On does it change anything: a night switched off, or another switched on
  // meanwhile (another tab), is left as it is.
  router.post('/admin/special-nights/:id/off', async (request, response) => {
    await nights.switchOff(request.params.id);
    response.status(204).end();
  });

  // Always refused (a night keeps its Banner), and kept so the refusal says why. The use case never returns, so there
  // is no answer to write.
  router.delete('/admin/special-nights/:id/banner', async (request) => {
    await nights.removeBanner(request.params.id);
  });

  return router;
}
