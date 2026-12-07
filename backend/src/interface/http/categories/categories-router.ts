import { Router } from 'express';
import type { CategoryService } from '../../../application/categories/category-service.ts';
import { parseBody } from '../validation.ts';
import { CategoryBody } from './category-body.ts';
import { adminCategoryJson, publicCategoriesJson } from './category-json.ts';

/**
 * Every route for Categories, for guests and for the admin panel. Each handler (a controller) does only HTTP: read
 * the request, call one use case, write the answer. It has no rules of its own and catches no errors: whatever a use
 * case throws (an unknown id, a slug another has) goes to the error handler, which answers it in the shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function categoriesRouter(categories: CategoryService): Router {
  const router = Router();

  router.get('/public/categories', async (_request, response) => {
    response.json(publicCategoriesJson(await categories.inSectionsForGuests()));
  });

  router.get('/admin/categories', async (_request, response) => {
    const listed = await categories.listForAdmin();
    response.json(listed.map(adminCategoryJson));
  });

  router.post('/admin/categories', async (request, response) => {
    const details = parseBody(CategoryBody, request.body);
    const added = await categories.add(details);
    response.status(201).json(adminCategoryJson(added));
  });

  router.put('/admin/categories/:id', async (request, response) => {
    const details = parseBody(CategoryBody, request.body);
    const edited = await categories.edit({ id: request.params.id, details });
    response.json(adminCategoryJson(edited));
  });

  router.delete('/admin/categories/:id', async (request, response) => {
    await categories.delete(request.params.id);
    response.status(204).end();
  });

  return router;
}
