import { AdminApiError, type AdminApi } from '../admin-api.ts';
import type { SeedStep } from '../seed-step.ts';

const open = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });

/**
 * The bar's details as the site showed them before the backend kept them (#39): the hours that js/main.js held, and the
 * contacts the home pages had written in. The site now reads them from the backend, and an Admin edits them in the
 * panel; these are only the first ones saved. The happy hour that js/main.js held (50 % off, 18:00–20:00, every night) is
 * not here since #65: it is its own aggregate, and every backend adds that starting one itself, as it starts.
 */
const SITE_VENUE_SETTINGS = {
  weeklySchedule: {
    monday: open('18:00', '23:30'),
    tuesday: open('18:00', '23:30'),
    wednesday: open('18:00', '23:30'),
    thursday: open('18:00', '02:00'),
    friday: open('18:00', '03:00'),
    saturday: open('18:00', '03:00'),
    sunday: open('18:00', '23:30'),
  },
  contacts: {
    reservationPhone: '+359 899 666 633',
    generalEmail: 'oscarclub.sf@gmail.com',
    eventsEmail: 'events@oscarclubsofia.com',
    eventsPhone: '+359 883 30 50 55',
    address: { bg: 'ул. „Славянска“ 15, 1000 София', en: '15 Slavyanska St, 1000 Sofia' },
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=Oscar+Club+Cocktail+bar%2C+Slavyanska+15%2C+Sofia',
    instagramHandle: 'oscarclub_official',
    facebookUrl: 'https://www.facebook.com/OscarClub.sf',
  },
};

/**
 * The venue settings step: through GET and PUT /admin/venue-settings. There is one VenueSettings, so "already there"
 * means saved at all: once an Admin has saved theirs, the seed never replaces them.
 */
export const venueSettingsStep: SeedStep = {
  name: 'venue settings',

  hasContent(api) {
    return areSaved(api);
  },

  async load(api) {
    if (await areSaved(api)) return { added: 0, skipped: 1 };
    await api.put('/admin/venue-settings', SITE_VENUE_SETTINGS);
    return { added: 1, skipped: 0 };
  },
};

// Until the VenueSettings are first saved, the backend answers 404 VENUE_SETTINGS_NOT_FOUND: it makes none up.
async function areSaved(api: AdminApi): Promise<boolean> {
  try {
    await api.get('/admin/venue-settings');
    return true;
  } catch (error) {
    if (error instanceof AdminApiError && error.code === 'VENUE_SETTINGS_NOT_FOUND') return false;
    throw error;
  }
}
