import { Router } from 'express';
import type { HappyHourService } from '../../../application/happy-hour/happy-hour-service.ts';
import { parseBody } from '../validation.ts';
import { HappyHourBody } from './happy-hour-body.ts';
import { happyHourJson } from './happy-hour-json.ts';

/**
 * Every route for the HappyHour (#65), for guests and for the admin panel, all in one shape. Each handler (a
 * controller) does only HTTP: read the request, call one use case, write the answer. It has no rules of its own and
 * catches no errors: whatever a use case throws goes to the error handler, which answers it in the shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function happyHourRouter(happyHour: HappyHourService): Router {
  const router = Router();

  router.get('/public/happy-hour', async (_request, response) => {
    response.json(happyHourJson(await happyHour.get()));
  });

  router.get('/admin/happy-hour', async (_request, response) => {
    response.json(happyHourJson(await happyHour.get()));
  });

  router.put('/admin/happy-hour', async (request, response) => {
    const details = parseBody(HappyHourBody, request.body);
    response.json(happyHourJson(await happyHour.replace(details)));
  });

  return router;
}
