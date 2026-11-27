import { Router } from 'express';
import type { CocktailService } from '../../../application/cocktails/cocktail-service.ts';
import { parseBody } from '../validation.ts';
import { CocktailBody } from './cocktail-body.ts';
import { adminCocktailJson, publicCocktailJson } from './cocktail-json.ts';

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
    const details = parseBody(CocktailBody, request.body);
    const added = await cocktails.add(details);
    response.status(201).json(adminCocktailJson(added));
  });

  router.put('/admin/cocktails/:id', async (request, response) => {
    const details = parseBody(CocktailBody, request.body);
    const edited = await cocktails.edit(request.params.id, details);
    response.json(adminCocktailJson(edited));
  });

  router.delete('/admin/cocktails/:id', async (request, response) => {
    await cocktails.delete(request.params.id);
    response.status(204).end();
  });

  return router;
}
