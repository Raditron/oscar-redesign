// Cocktails for the tests, added and read back through the admin API, the way the admin panel does: never written to
// or read from the database directly.
import type { Test } from 'supertest';
import { expectStatus } from './expect-status.ts';
import { testImage } from './images.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** A Cocktail's photo as the API gives it. */
export interface PhotoJson {
  readonly path: string;
  readonly width: number;
  readonly height: number;
  readonly alt: LocalizedTextJson;
}

/** A Cocktail as the admin panel lists it. */
export interface AdminCocktail {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly signature: boolean;
  readonly slogan: LocalizedTextJson | null;
  readonly description: LocalizedTextJson | null;
  readonly ingredients: LocalizedTextJson;
  readonly baseSpirit: string;
  readonly volumeMl: number;
  readonly price: number;
  readonly accentColour: string | null;
  readonly featured: boolean;
  readonly hidden: boolean;
  readonly position: number;
  readonly photo: PhotoJson | null;
}

/** Tarator, a Signature cocktail, as the menu card shows it and the admin panel sends it: not featured. */
export const TARATOR = {
  slug: 'tarator',
  name: 'Tarator',
  signature: true,
  slogan: { bg: 'Тараторът е студена супа.', en: 'Tarator is a cold cucumber soup.' },
  description: {
    bg: 'Нашият е в чаша: водка, Скинос, лимон и битер, с краставица, копър и пекан отгоре.',
    en: 'Ours comes in a glass: vodka, Skinos, lemon and bitters, topped with cucumber, dill and a pecan.',
  },
  ingredients: { bg: 'водка, Скинос, лимон, битер', en: 'vodka, Skinos, lemon, bitters' },
  baseSpirit: 'vodka',
  volumeMl: 280,
  price: 1000,
  accentColour: 'garden',
  featured: false,
  hidden: false,
  position: 1,
};

/**
 * A Negroni, a Classic cocktail, as the admin panel sends it: with no slogan, description or accent colour, which a
 * Classic doesn't need, and not featured, which a Classic never is.
 */
export const NEGRONI = {
  slug: 'negroni',
  name: 'Negroni',
  signature: false,
  slogan: null,
  description: null,
  ingredients: { bg: 'джин, Кампари, червен вермут', en: 'gin, Campari, red vermouth' },
  baseSpirit: 'gin',
  volumeMl: 120,
  price: 900,
  accentColour: null,
  featured: false,
  hidden: false,
  position: 1,
};

/** The alt text the menu card gives Tarator's photo. */
export const TARATOR_ALT = { bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' };

/** A Cocktail of its own, Tarator's kind unless `changes` say, at `position`, for tests about many Cocktails. */
export function cocktailAt(slug: string, position: number, changes: object = {}) {
  return { ...TARATOR, slug, name: `Cocktail ${slug}`, position, ...changes };
}

/** A Classic cocktail of its own, at `position`. */
export function classicAt(slug: string, position: number, changes: object = {}) {
  return { ...NEGRONI, slug, name: `Classic ${slug}`, position, ...changes };
}

/** A photo as a test sends it in a form upload, as the browser would: each part a small JPEG's unless given. */
export interface SentPhoto {
  /** The photo's bytes; a small JPEG unless given. */
  readonly image?: Buffer;
  /** The alt text sent with it; Tarator's unless given. Either language may be left out to test that. */
  readonly alt?: Partial<LocalizedTextJson>;
  /** The file's name and type as the browser sends them; a JPEG's unless given. Neither is trusted. */
  readonly filename?: string;
  readonly contentType?: string;
}

/** A small JPEG, the photo the tests give a Signature cocktail unless they say. */
export const smallPhoto = (): Promise<Buffer> => testImage({ width: 800, height: 800, format: 'jpeg' });

/**
 * Sends a Cocktail's details with a photo, as the admin panel does when a photo comes with them: a form upload, the
 * details as JSON text in `details` (sent as they are when given as text), the photo in `file` and its alt text in
 * `alt.bg` and `alt.en`.
 */
export async function withPhoto(request: Test, details: object | string, upload: SentPhoto = {}): Promise<Test> {
  const { alt = TARATOR_ALT, filename = 'photo.jpg', contentType = 'image/jpeg' } = upload;
  const detailsText = typeof details === 'string' ? details : JSON.stringify(details);
  let form = request.field('details', detailsText).attach('file', upload.image ?? (await smallPhoto()), { filename, contentType });
  if (alt.bg !== undefined) form = form.field('alt.bg', alt.bg);
  if (alt.en !== undefined) form = form.field('alt.en', alt.en);
  return form;
}

/**
 * POST /admin/cocktails as the admin panel sends it, and the raw answer: a Signature cocktail as a form upload with its
 * photo (`photo`, a small JPEG unless given), a Classic as JSON. `photo: null` sends a Signature cocktail as JSON too,
 * with none.
 */
export async function postCocktail(api: TestApi, cocktail: Readonly<Record<string, unknown>>, photo?: SentPhoto | null) {
  const request = api.post('/admin/cocktails').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  if (cocktail.signature === true && photo !== null) return withPhoto(request, cocktail, photo);
  return request.send(cocktail);
}

/** Adds the Cocktail as an Admin would (a Signature one with a small JPEG), and returns it as the backend answered. */
export async function addCocktail(api: TestApi, cocktail: Readonly<Record<string, unknown>>): Promise<AdminCocktail> {
  const response = await postCocktail(api, cocktail);
  expectStatus(response, 201);
  return response.body;
}

/** Adds the Signature cocktail featured, with its photo, in one go, as the admin panel does with one Save. */
export function addFeaturedCocktail(api: TestApi, cocktail: object): Promise<AdminCocktail> {
  return addCocktail(api, { ...cocktail, signature: true, featured: true });
}

/** Changes the Cocktail with that id as an Admin would, with JSON, and returns it as the backend answered. */
export async function editCocktail(api: TestApi, id: string, cocktail: object): Promise<AdminCocktail> {
  const response = await api
    .put(`/admin/cocktails/${id}`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(cocktail);
  expectStatus(response, 200);
  return response.body;
}

/** PUT /admin/cocktails/:id/photo as the admin panel sends it, a form upload; returns the raw answer. */
export async function uploadPhoto(api: TestApi, id: string, image: Buffer, options: Omit<SentPhoto, 'image'> = {}) {
  const { alt = TARATOR_ALT, filename = 'photo.jpg', contentType = 'image/jpeg' } = options;
  let request = api
    .put(`/admin/cocktails/${id}/photo`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .attach('file', image, { filename, contentType });
  if (alt.bg !== undefined) request = request.field('alt.bg', alt.bg);
  if (alt.en !== undefined) request = request.field('alt.en', alt.en);
  return request;
}

/** Gives the Cocktail a new photo, a small JPEG unless `image` is given, and returns it as the backend answered. */
export async function givePhoto(api: TestApi, id: string, image?: Buffer): Promise<AdminCocktail> {
  const response = await uploadPhoto(api, id, image ?? (await smallPhoto()));
  expectStatus(response, 200);
  return response.body;
}

/** Every Cocktail, as GET /admin/cocktails lists them. */
export async function adminCocktailList(api: TestApi): Promise<AdminCocktail[]> {
  const response = await api.get('/admin/cocktails').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  expectStatus(response, 200);
  return response.body;
}

/** A Cocktail as the admin panel sends it back to change it: its details, without its id or its photo. */
export function asSent({ id: _id, photo: _photo, ...cocktail }: AdminCocktail) {
  return cocktail;
}
