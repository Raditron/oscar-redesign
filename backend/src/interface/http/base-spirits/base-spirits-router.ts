import { Router } from 'express';
import type { BaseSpiritService } from '../../../application/base-spirits/base-spirit-service.ts';
import { parseBody } from '../validation.ts';
import { BaseSpiritBody } from './base-spirit-body.ts';
import { adminBaseSpiritJson, publicBaseSpiritJson } from './base-spirit-json.ts';

/**
 * Every route for Base spirits (#58), for guests and for the admin panel. Each handler (a controller) does only HTTP:
 * read the request, call one use case, write the answer. It has no rules of its own and catches no errors: whatever a
 * use case throws (an unknown id, a base spirit a Cocktail is on) goes to the error handler, which answers it in the
 * shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function baseSpiritsRouter(baseSpirits: BaseSpiritService): Router {
  const router = Router();

  router.get('/public/base-spirits', async (_request, response) => {
    response.json((await baseSpirits.list()).map(publicBaseSpiritJson));
  });

  router.get('/admin/base-spirits', async (_request, response) => {
    response.json((await baseSpirits.list()).map(adminBaseSpiritJson));
  });

  router.post('/admin/base-spirits', async (request, response) => {
    const added = await baseSpirits.add(parseBody(BaseSpiritBody, request.body));
    response.status(201).json(adminBaseSpiritJson(added));
  });

  router.put('/admin/base-spirits/:id', async (request, response) => {
    const details = parseBody(BaseSpiritBody, request.body);
    const edited = await baseSpirits.edit({ id: request.params.id, details });
    response.json(adminBaseSpiritJson(edited));
  });

  router.delete('/admin/base-spirits/:id', async (request, response) => {
    await baseSpirits.delete(request.params.id);
    response.status(204).end();
  });

  return router;
}
