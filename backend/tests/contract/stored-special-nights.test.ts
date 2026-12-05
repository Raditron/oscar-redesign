// Seam: the HTTP API of the fully composed backend, over a database that already holds a Special night stored by an
// older backend. Before #59 a night had no switch for the regular menu, and its document has no `showsRegularMenu`
// field: it reads as off, showing only its own menu, in the admin panel and for guests alike. No migration writes the
// field in. Like stored-cocktails.test.ts, this test writes the night's document to the database directly, since no
// request can store what an older backend stored; it switches the night on over HTTP, as an Admin would.
import { describe, expect, it } from 'vitest';
import { expectStatus } from '../support/expect-status.ts';
import { switchOn } from '../support/special-nights.ts';
import { asAdmin, freshDatabase } from '../support/test-backend.ts';

/** Halloween's document as the backend stored it before #59: no `showsRegularMenu`, one line of its own. */
const STORED_BEFORE_59 = {
  _id: 'the-halloween',
  title: { bg: 'Хелоуин', en: 'Halloween' },
  shortText: null,
  menu: {
    ownGroups: [
      {
        id: 'potions',
        name: { bg: 'Отвари', en: 'Potions' },
        servingSize: null,
        items: [{ id: 'brew', name: { bg: 'Вещерска отвара', en: 'Witch’s brew' }, note: null, priceCents: 800, hidden: false }],
      },
    ],
    picks: [],
  },
  banner: { file: 'banner.webp', width: 1920, height: 640, alt: { bg: 'Тикви на бара', en: 'Pumpkins on the bar' } },
};

describe('a Special night stored before it could show the regular menu', () => {
  it('reads as showing only its own menu, in the admin panel and, switched on, for guests', async () => {
    const db = await freshDatabase();
    await db.collection<{ _id: string }>('specialNights').insertOne(STORED_BEFORE_59);
    const { api, authorization } = await asAdmin({ db });
    expectStatus(await switchOn(api, 'the-halloween'), 204);

    const admin = await api.get('/admin/special-nights').set('Authorization', authorization);
    const guests = await api.get('/public/special-night');

    expectStatus(admin, 200);
    expect(admin.body).toMatchObject([{ id: 'the-halloween', showsRegularMenu: false, on: true }]);
    expectStatus(guests, 200);
    expect(guests.body.menu.regular).toBeNull();
  });
});
