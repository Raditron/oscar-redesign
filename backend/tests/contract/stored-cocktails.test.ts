// Seam: the HTTP API of the fully composed backend, over a database that already holds Cocktails stored by an older
// backend. Before #45 every Cocktail was a Signature one, and its document has no `signature` field: it reads as a
// Signature cocktail. A document that breaks a rule is never read as a Cocktail: the list answers 500 and logs which.
// With stored-special-nights.test.ts, the only tests that write to the database directly, since no request can store
// what an older backend stored.
import { describe, expect, it } from 'vitest';
import { expectStatus } from '../support/expect-status.ts';
import { asAdmin, freshDatabase } from '../support/test-backend.ts';

/** Tarator's document as the backend stored it before #45: no `signature`, and a photo, as #42 left it. */
const STORED_BEFORE_45 = {
  _id: 'the-tarator',
  slug: 'tarator',
  name: 'Tarator',
  slogan: { bg: 'Тараторът е студена супа.', en: 'Tarator is a cold cucumber soup.' },
  description: { bg: 'водка, Скинос, лимон, битер', en: 'vodka, Skinos, lemon, bitters' },
  ingredients: { bg: 'водка, Скинос, лимон, битер', en: 'vodka, Skinos, lemon, bitters' },
  baseSpirit: 'vodka',
  volumeMl: 280,
  priceCents: 1000,
  accentColour: 'garden',
  featured: true,
  hidden: false,
  position: 1,
  photo: { file: 'tarator.webp', width: 560, height: 566, alt: { bg: 'Tarator', en: 'Tarator' } },
};

/** A backend on a database holding `documents` in its `cocktails` collection, what it logs, and an Admin's header. */
async function backendHolding(...documents: object[]) {
  const db = await freshDatabase();
  await db.collection<{ _id: string }>('cocktails').insertMany(documents as { _id: string }[]);
  const logged: string[] = [];
  const logger = { error: (message: string, error: unknown) => void logged.push(`${message}: ${error instanceof Error ? error.message : error}`) };
  const { api, authorization } = await asAdmin({ db, logger });
  return { api, authorization, logged };
}

describe('a Cocktail stored before Classic cocktails existed', () => {
  it('reads as a Signature cocktail, for guests and in the admin panel alike', async () => {
    const { api, authorization } = await backendHolding(STORED_BEFORE_45);

    const guests = await api.get('/public/cocktails');
    const admin = await api.get('/admin/cocktails').set('Authorization', authorization);

    expectStatus(guests, 200);
    expect(guests.body).toMatchObject([{ slug: 'tarator', signature: true, featured: true, photo: { path: 'photos/tarator.webp' } }]);
    expectStatus(admin, 200);
    expect(admin.body).toMatchObject([{ id: 'the-tarator', signature: true }]);
  });

  it('with no photo, breaks a Signature cocktail\'s rule, and is never read as one: the list answers 500 and the backend logs which', async () => {
    const { api, logged } = await backendHolding({ ...STORED_BEFORE_45, featured: false, photo: null });

    const response = await api.get('/public/cocktails');

    expectStatus(response, 500);
    expect(response.body).toEqual({ code: 'INTERNAL_ERROR', message: expect.any(String) });
    expect(logged.join('\n')).toContain('the-tarator');
  });

  it.each([
    ['a Classic with a photo', { signature: false, featured: false }],
    ['a featured Classic', { signature: false, photo: null }],
  ])('%s is never read as one: the list answers 500', async (_case, broken) => {
    const { api } = await backendHolding({ ...STORED_BEFORE_45, ...broken });

    expectStatus(await api.get('/public/cocktails'), 500);
  });
});
