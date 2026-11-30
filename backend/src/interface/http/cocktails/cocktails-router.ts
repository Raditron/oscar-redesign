import { Router, type Request, type Response } from 'express';
import type { CocktailInput, CocktailService } from '../../../application/cocktails/cocktail-service.ts';
import { parseBody } from '../validation.ts';
import { CocktailBody, CocktailUploadBody } from './cocktail-body.ts';
import { adminCocktailJson, publicCocktailJson } from './cocktail-json.ts';
import { PhotoAltBody, PhotoUploadBody } from './photo-body.ts';
import { readCocktailUpload, readPhotoUpload } from './photo-upload.ts';

/**
 * A Cocktail as one Save of the admin form sends it: as JSON, its details alone; as a form upload, its details with a
 * photo (how a Signature cocktail comes, and how a Classic is made Signature).
 */
async function readCocktail(request: Request, response: Response): Promise<CocktailInput> {
  if (!request.is('multipart/form-data')) return { details: parseBody(CocktailBody, request.body), photo: null };
  return parseBody(CocktailUploadBody, await readCocktailUpload(request, response));
}

/**
 * Every route for Cocktails, for guests and for the admin panel. Each handler (a controller) does only HTTP: read the
 * request, call one use case, write the answer. It has no rules of its own and catches no errors: whatever a use case
 * throws (an unknown id, a slug another has) goes to the error handler, which answers it in the shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function cocktailsRouter(cocktails: CocktailService): Router {
  const router = Router();

  router.get('/public/cocktails', async (_request, response) => {
    const shown = await cocktails.listForGuests();
    response.json(shown.map(publicCocktailJson));
  });

  router.get('/admin/cocktails', async (_request, response) => {
    const listed = await cocktails.listForAdmin();
    response.json(listed.map(adminCocktailJson));
  });

  router.post('/admin/cocktails', async (request, response) => {
    const added = await cocktails.add(await readCocktail(request, response));
    response.status(201).json(adminCocktailJson(added));
  });

  router.put('/admin/cocktails/:id', async (request, response) => {
    const edited = await cocktails.edit({ id: request.params.id, ...(await readCocktail(request, response)) });
    response.json(adminCocktailJson(edited));
  });

  router.delete('/admin/cocktails/:id', async (request, response) => {
    await cocktails.delete(request.params.id);
    response.status(204).end();
  });

  // The photo also has routes of its own, to replace it or describe it anew without the details. Each answers with the
  // whole Cocktail, as the other admin routes do, so the panel shows what was saved.

  router.put('/admin/cocktails/:id/photo', async (request, response) => {
    const { file, alt } = parseBody(PhotoUploadBody, await readPhotoUpload(request, response));
    const changed = await cocktails.setPhoto({ id: request.params.id, photo: { bytes: file, alt } });
    response.json(adminCocktailJson(changed));
  });

  router.put('/admin/cocktails/:id/photo/alt', async (request, response) => {
    const alt = parseBody(PhotoAltBody, request.body);
    const changed = await cocktails.changePhotoAlt({ id: request.params.id, alt });
    response.json(adminCocktailJson(changed));
  });

  // Always refused (a Signature cocktail keeps its photo, a Classic has none), and kept so the refusal says why. The use
  // case never returns, so there is no answer to write.
  router.delete('/admin/cocktails/:id/photo', async (request) => {
    await cocktails.removePhoto(request.params.id);
  });

  return router;
}
