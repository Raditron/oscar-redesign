// Special nights for the tests, added and read back through the admin API, the way the admin panel does: never written
// to or read from the database directly.
import type { Test } from 'supertest';
import { expectStatus } from './expect-status.ts';
import { testImage } from './images.ts';
import { withDetails, type PhotoJson, type SentPhoto } from './photos.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** A Special night as the admin panel lists it. */
export interface AdminSpecialNight {
  readonly id: string;
  readonly title: LocalizedTextJson;
  readonly shortText: LocalizedTextJson | null;
  readonly banner: PhotoJson;
}

/** Halloween, as the admin panel sends a Special night's details: its title and its short text. */
export const HALLOWEEN = {
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: { bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' },
};

/** The alt text of Halloween's Banner. */
export const HALLOWEEN_ALT = { bg: 'Тикви и свещи на бара', en: 'Pumpkins and candles on the bar' };

/** A Banner as a test sends it: a wide JPEG, 1200 × 400, unless given. */
export const smallBanner = (): Promise<Buffer> => testImage({ width: 1200, height: 400, format: 'jpeg' });

/**
 * Sends a Special night's details with its Banner, as the admin panel does (see withDetails): a small wide JPEG with
 * Halloween's Banner's alt text unless given.
 */
export async function withBanner(request: Test, details: object | string, upload: SentPhoto = {}): Promise<Test> {
  return withDetails(request, details, { ...upload, image: upload.image ?? (await smallBanner()), alt: upload.alt ?? HALLOWEEN_ALT });
}

/** POST /admin/special-nights as the admin panel sends it, with its Banner; returns the raw answer. */
export async function postSpecialNight(api: TestApi, details: object = HALLOWEEN, upload: SentPhoto = {}) {
  const request = api.post('/admin/special-nights').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  return withBanner(request, details, upload);
}

/** Adds the Special night as an Admin would, with a small Banner unless given, and returns it as the backend answered. */
export async function addSpecialNight(api: TestApi, details: object = HALLOWEEN, upload: SentPhoto = {}): Promise<AdminSpecialNight> {
  const response = await postSpecialNight(api, details, upload);
  expectStatus(response, 201);
  return response.body;
}

/** Every Special night, as GET /admin/special-nights lists them. */
export async function adminSpecialNightList(api: TestApi): Promise<AdminSpecialNight[]> {
  const response = await api.get('/admin/special-nights').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  expectStatus(response, 200);
  return response.body;
}

/** A Special night as the admin panel sends it back as JSON, to change it and keep its Banner: details and alt text. */
export function asSent({ title, shortText, banner }: AdminSpecialNight) {
  return { title, shortText, alt: banner.alt };
}
