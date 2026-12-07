import { Router } from 'express';
import type { SectionService } from '../../../application/sections/section-service.ts';
import { parseBody } from '../validation.ts';
import { SectionBody } from './section-body.ts';
import { adminSectionJson } from './section-json.ts';

/**
 * Every route for Sections (#60), for the admin panel. Guests read the Sections inside GET /public/categories, with
 * their Categories (categories-router.ts): there is no /public/sections. Each handler (a controller) does only HTTP:
 * read the request, call one use case, write the answer. It has no rules of its own and catches no errors: whatever a
 * use case throws (an unknown id, a slug another has, a Section that holds a Category) goes to the error handler, which
 * answers it in the shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token.
 */
export function sectionsRouter(sections: SectionService): Router {
  const router = Router();

  router.get('/admin/sections', async (_request, response) => {
    response.json((await sections.list()).map(adminSectionJson));
  });

  router.post('/admin/sections', async (request, response) => {
    const added = await sections.add(parseBody(SectionBody, request.body));
    response.status(201).json(adminSectionJson(added));
  });

  router.put('/admin/sections/:id', async (request, response) => {
    const details = parseBody(SectionBody, request.body);
    const edited = await sections.edit({ id: request.params.id, details });
    response.json(adminSectionJson(edited));
  });

  router.delete('/admin/sections/:id', async (request, response) => {
    await sections.delete(request.params.id);
    response.status(204).end();
  });

  return router;
}
