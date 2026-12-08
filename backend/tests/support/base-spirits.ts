// Base spirits for the tests (#58), added, changed and read back through the admin API, the way the admin panel does:
// never written to or read from the database directly.
import { expectStatus } from './expect-status.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** A Base spirit as the admin panel lists it. */
export interface AdminBaseSpirit {
  readonly id: string;
  readonly name: LocalizedTextJson;
  readonly position: number;
}

/**
 * The seven every backend starts with, as guests get them, written out here from the menu's chips before #58 rather
 * than taken from the domain.
 */
export const STARTING_BASE_SPIRITS = [
  { id: 'vodka', name: { bg: 'Водка', en: 'Vodka' } },
  { id: 'whiskey', name: { bg: 'Уиски', en: 'Whiskey' } },
  { id: 'rum', name: { bg: 'Ром', en: 'Rum' } },
  { id: 'tequila', name: { bg: 'Текила', en: 'Tequila' } },
  { id: 'gin', name: { bg: 'Джин', en: 'Gin' } },
  { id: 'cognac', name: { bg: 'Коняк', en: 'Cognac' } },
  { id: 'soju', name: { bg: 'Соджу', en: 'Soju' } },
] as const;

/** Mezcal, the base spirit #58's owner adds, as the admin panel sends it: eighth, after the seven. */
export const MEZCAL = { name: { bg: 'Мескал', en: 'Mezcal' }, position: 8 };

/** Adds the Base spirit as an Admin would, and returns it as the backend answered. */
export async function addBaseSpirit({ api, spirit = MEZCAL }: { api: TestApi; spirit?: object }): Promise<AdminBaseSpirit> {
  const response = await api
    .post('/admin/base-spirits')
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(spirit);
  expectStatus(response, 201);
  return response.body;
}

/** Changes the Base spirit with that id as an Admin would (a rename, a move), and returns it as the backend answered. */
export async function editBaseSpirit({ api, id, spirit }: { api: TestApi; id: string; spirit: object }): Promise<AdminBaseSpirit> {
  const response = await api
    .put(`/admin/base-spirits/${id}`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(spirit);
  expectStatus(response, 200);
  return response.body;
}

/** Every Base spirit, as GET /admin/base-spirits lists them. */
export async function adminBaseSpiritList(api: TestApi): Promise<AdminBaseSpirit[]> {
  const response = await api.get('/admin/base-spirits').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  expectStatus(response, 200);
  return response.body;
}

/** Every Base spirit's English name, as guests get them from GET /public/base-spirits, in order. */
export async function publicBaseSpiritNames(api: TestApi): Promise<string[]> {
  const response = await api.get('/public/base-spirits');
  expectStatus(response, 200);
  return response.body.map((spirit: { name: LocalizedTextJson }) => spirit.name.en);
}
