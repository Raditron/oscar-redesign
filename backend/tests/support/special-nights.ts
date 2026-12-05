// Special nights for the tests, added and read back through the admin API, the way the admin panel does: never written
// to or read from the database directly.
import type { Test } from 'supertest';
import { addCategory, SCOTCH, type AdminMenuItem } from './categories.ts';
import { addCocktail, NEGRONI, TARATOR } from './cocktails.ts';
import { expectStatus } from './expect-status.ts';
import { testImage } from './images.ts';
import { withDetails, type PhotoJson, type SentPhoto } from './photos.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** An Own group of a night's menu as the admin panel gets it: its id, and every one of its MenuItems with theirs. */
export interface AdminOwnGroup {
  readonly id: string;
  readonly name: LocalizedTextJson;
  readonly servingSize: LocalizedTextJson | null;
  readonly items: readonly AdminMenuItem[];
}

/** A Pick as the API writes it, both ways: a Cocktail or a Category by its id, and a Cocktail's Night price in cents. */
export interface PickJson {
  readonly kind: 'cocktail' | 'category';
  readonly id: string;
  readonly nightPrice: number | null;
}

/** A Special night as the admin panel lists it. */
export interface AdminSpecialNight {
  readonly id: string;
  readonly title: LocalizedTextJson;
  readonly shortText: LocalizedTextJson | null;
  readonly menu: { readonly ownGroups: readonly AdminOwnGroup[]; readonly picks: readonly PickJson[] };
  /** Whether guests see the regular menu too, under its own (#59). */
  readonly showsRegularMenu: boolean;
  readonly banner: PhotoJson;
  /** Whether it is the night that is On (#49). */
  readonly on: boolean;
}

/** A menu with nothing on it, as the admin panel sends a draft's. */
export const EMPTY_MENU = { ownGroups: [], picks: [] };

/** Halloween, as the admin panel sends a Special night's details: its title, its short text and, empty, its menu. */
export const HALLOWEEN = {
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: { bg: 'DJ от 22:00, дрескод черно', en: 'DJ from 22:00, dress code black' },
  menu: EMPTY_MENU,
};

/** A new MenuItem of an Own group as the admin panel sends it (no id yet), named the same in both languages, shown. */
export const newLine = (name: string, price: number | null = 800) => ({ id: null, name: { bg: name, en: name }, note: null, price, hidden: false });

/** A new Own group as the admin panel sends it (no id yet), named the same in both languages, with the items given. */
export const newGroup = (name: string, items: readonly object[]) => ({ id: null, name: { bg: name, en: name }, servingSize: null, items });

/** A Pick of the Cocktail with that id, at a Night price in cents, or at its own (null). */
export const cocktailPick = (id: string, nightPrice: number | null = null): PickJson => ({ kind: 'cocktail', id, nightPrice });

/** A Pick of the Category with that id. */
export const categoryPick = (id: string): PickJson => ({ kind: 'category', id, nightPrice: null });

/** A night of its own, named the same in both languages, with one line of its own unless its menu is given. */
export const nightNamed = (en: string, menu: object = { ownGroups: [newGroup('Potions', [newLine('Witch’s brew')])], picks: [] }) => ({
  title: { bg: en, en },
  shortText: null,
  menu,
});

/** Tarator (Signature), a Negroni (Classic) and Scotch whisky on the regular menu, as an Admin adds them, for a night to pick. */
export async function addRegularMenu(api: TestApi) {
  return { tarator: await addCocktail(api, TARATOR), negroni: await addCocktail(api, NEGRONI), scotch: await addCategory(api, SCOTCH) };
}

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

/**
 * A Special night as the admin panel sends it back as JSON, to change it and keep its Banner: its details, its menu
 * among them, every Own group and MenuItem with its id, its switch for the regular menu (#59), and the alt text.
 */
export function asSent({ title, shortText, menu, showsRegularMenu, banner }: AdminSpecialNight) {
  return { title, shortText, menu, showsRegularMenu, alt: banner.alt };
}

/**
 * A Special night as the admin panel from before #59 sends it back: as asSent, without the switch for the regular
 * menu, which that panel doesn't know. The bar may still have it for a while once the backend is deployed.
 */
export function asSentBefore59(night: AdminSpecialNight) {
  const { showsRegularMenu: _unknown, ...sent } = asSent(night);
  return sent;
}

/** PUT /admin/special-nights/:id as JSON, as the admin panel sends a change that keeps the Banner; the raw answer. */
export async function putSpecialNight(api: TestApi, id: string, body: object) {
  return api.put(`/admin/special-nights/${id}`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`).send(body);
}

/** POST /admin/special-nights/:id/on, as the admin panel switches a night on (#49); the raw answer. */
export async function switchOn(api: TestApi, id: string) {
  return api.post(`/admin/special-nights/${id}/on`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
}

/** POST /admin/special-nights/:id/off, as the admin panel switches a night off (#49); the raw answer. */
export async function switchOff(api: TestApi, id: string) {
  return api.post(`/admin/special-nights/${id}/off`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
}

/** The night guests see now, as GET /public/special-night answers it: null while none is on. */
export async function nightGuestsSee(api: TestApi) {
  const response = await api.get('/public/special-night');
  expectStatus(response, 200);
  return response.body;
}

/** The English titles of the nights the admin list says are on (#49). */
export async function titlesOn(api: TestApi): Promise<string[]> {
  return (await adminSpecialNightList(api)).filter((night) => night.on).map((night) => night.title.en);
}

/** GET /admin/special-nights/:id/preview, as the admin panel's «Преглед» has the menu page read a night (#50); the raw answer. */
export async function previewNight(api: TestApi, id: string) {
  return api.get(`/admin/special-nights/${id}/preview`).set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
}
