// Sections for the tests (#60), added, changed and read back through the admin API, the way the admin panel does:
// never written to or read from the database directly.
import { expectStatus } from './expect-status.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** A Section as the admin panel lists it. */
export interface AdminSection {
  readonly id: string;
  readonly slug: string;
  readonly name: LocalizedTextJson;
  readonly description: LocalizedTextJson | null;
  readonly look: 'list' | 'accordion';
  readonly position: number;
}

/**
 * The three every backend starts with, as the admin panel lists them, written out here from #60 rather than
 * taken from the domain.
 */
export const STARTING_SECTIONS: readonly AdminSection[] = [
  { id: 'shots', slug: 'shots', name: { bg: 'Шотове', en: 'Shots' }, description: null, look: 'list', position: 1 },
  { id: 'sets', slug: 'sets', name: { bg: 'Сетове', en: 'Sets' }, description: null, look: 'list', position: 2 },
  {
    id: 'spirits',
    slug: 'spirits',
    name: { bg: 'Спиртни напитки', en: 'Spirits' },
    description: { bg: 'Уиски, джин, вино, бира. Мерим по 50 ml, текилата по 25.', en: 'Whisky, gin, wine, beer. We pour 50 ml, tequila 25.' },
    look: 'accordion',
    position: 3,
  },
];

/** Nuts, the Section the owner asked for (#60), as the admin panel sends it: a List with a description, after the spirits. */
export const NUTS = {
  slug: 'nuts',
  name: { bg: 'Ядки', en: 'Nuts' },
  description: { bg: 'Към питието.', en: 'With your drink.' },
  look: 'list',
  position: 4,
} as const;

/** A Section as the admin panel sends it back to change it. */
export function asSent({ id: _id, ...section }: AdminSection) {
  return section;
}

/** Adds the Section as an Admin would, and returns it as the backend answered. */
export async function addSection({ api, section = NUTS }: { api: TestApi; section?: object }): Promise<AdminSection> {
  const response = await api
    .post('/admin/sections')
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(section);
  expectStatus(response, 201);
  return response.body;
}

/** Changes the Section with that id as an Admin would (a rename, a move, …), and returns it as the backend answered. */
export async function editSection({ api, id, section }: { api: TestApi; id: string; section: object }): Promise<AdminSection> {
  const response = await api
    .put(`/admin/sections/${id}`)
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(section);
  expectStatus(response, 200);
  return response.body;
}

/** Every Section, as GET /admin/sections lists them. */
export async function adminSectionList(api: TestApi): Promise<AdminSection[]> {
  const response = await api.get('/admin/sections').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  expectStatus(response, 200);
  return response.body;
}

/** Every Section's id, in the order guests get them from GET /public/categories. */
export async function publicSectionIds(api: TestApi): Promise<string[]> {
  const response = await api.get('/public/categories');
  expectStatus(response, 200);
  return response.body.sections.map((section: { id: string }) => section.id);
}
