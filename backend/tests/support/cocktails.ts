// Cocktails for the tests, added and read back through the admin API, the way the admin panel does: never written to
// or read from the database directly.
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
  readonly slogan: LocalizedTextJson;
  readonly description: LocalizedTextJson;
  readonly ingredients: LocalizedTextJson;
  readonly baseSpirit: string;
  readonly volumeMl: number;
  readonly price: number;
  readonly accentColour: string;
  readonly featured: boolean;
  readonly hidden: boolean;
  readonly position: number;
  readonly photo: PhotoJson | null;
}

/**
 * Tarator, as the menu card shows it, and as the admin panel sends it: not featured, since a new Cocktail has no photo
 * yet (featuredCocktail adds one with its photo, featured).
 */
export const TARATOR = {
  slug: 'tarator',
  name: 'Tarator',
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

/** The alt text the menu card gives Tarator's photo. */
export const TARATOR_ALT = { bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' };

/** A Cocktail of its own, at `position`, for tests about many Cocktails. */
export function cocktailAt(slug: string, position: number, changes: object = {}) {
  return { ...TARATOR, slug, name: `Cocktail ${slug}`, position, ...changes };
}

/** Adds the Cocktail as an Admin would, and returns it as the backend answered. */
export async function addCocktail(api: TestApi, cocktail: object): Promise<AdminCocktail> {
  const response = await api
    .post('/admin/cocktails')
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(cocktail);
  expectStatus(response, 201);
  return response.body;
}

/** Changes the Cocktail with that id as an Admin would, and returns it as the backend answered. */
export async function editCocktail(api: TestApi, id: string, cocktail: object): Promise<AdminCocktail> {
  const response = await api
    .put(`/admin/cocktails/${id}`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(cocktail);
  expectStatus(response, 200);
  return response.body;
}

export interface UploadOptions {
  /** The alt text sent with it; Tarator's unless given. Either language may be left out to test that. */
  readonly alt?: Partial<LocalizedTextJson>;
  /** The file's name and type as the browser sends them; a JPEG's unless given. Neither is trusted. */
  readonly filename?: string;
  readonly contentType?: string;
}

/** PUT /admin/cocktails/:id/photo as the admin panel sends it, a form upload; returns the raw answer. */
export async function uploadPhoto(api: TestApi, id: string, image: Buffer, options: UploadOptions = {}) {
  const { alt = TARATOR_ALT, filename = 'photo.jpg', contentType = 'image/jpeg' } = options;
  let request = api
    .put(`/admin/cocktails/${id}/photo`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .attach('file', image, { filename, contentType });
  if (alt.bg !== undefined) request = request.field('alt.bg', alt.bg);
  if (alt.en !== undefined) request = request.field('alt.en', alt.en);
  return request;
}

/** Gives the Cocktail a photo, a small JPEG unless `image` is given, and returns it as the backend answered. */
export async function givePhoto(api: TestApi, id: string, image?: Buffer): Promise<AdminCocktail> {
  const response = await uploadPhoto(api, id, image ?? (await testImage({ width: 800, height: 800, format: 'jpeg' })));
  expectStatus(response, 200);
  return response.body;
}

/**
 * Adds the Cocktail featured, the way the admin panel does with one Save: added, given a photo, then featured.
 * Returns it as the backend last answered.
 */
export async function addFeaturedCocktail(api: TestApi, cocktail: object): Promise<AdminCocktail> {
  const added = await addCocktail(api, { ...cocktail, featured: false });
  await givePhoto(api, added.id);
  return editCocktail(api, added.id, { ...cocktail, featured: true });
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
