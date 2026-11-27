import { Router } from 'express';
import type { VenueSettingsService } from '../../../application/venue-settings/venue-settings-service.ts';
import { parseBody } from '../validation.ts';
import { VenueSettingsBody } from './venue-settings-body.ts';
import { venueSettingsJson } from './venue-settings-json.ts';

/**
 * Every route for the VenueSettings, for guests and for the admin panel. Each handler (a controller) does only HTTP:
 * read the request, call one use case, write the answer. It has no rules of its own and catches no errors: whatever a
 * use case throws (no VenueSettings saved yet, say) goes to the error handler, which answers it in the shared format.
 *
 * Who may call which route is decided by its path alone, in http-app.ts: /admin/… needs a token, /public/… doesn't.
 */
export function venueSettingsRouter(venueSettings: VenueSettingsService): Router {
  const router = Router();

  router.get('/public/venue-settings', async (_request, response) => {
    response.json(venueSettingsJson(await venueSettings.get()));
  });

  router.get('/admin/venue-settings', async (_request, response) => {
    response.json(venueSettingsJson(await venueSettings.get()));
  });

  router.put('/admin/venue-settings', async (request, response) => {
    const details = parseBody(VenueSettingsBody, request.body);
    response.json(venueSettingsJson(await venueSettings.replace(details)));
  });

  return router;
}
