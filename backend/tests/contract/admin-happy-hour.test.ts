// Seam: the HTTP API of the fully composed backend. The admin panel reads and replaces the one HappyHour (#65) at
// /admin/happy-hour, with the token from a login: a switch, a window for each weekday's night, a main percentage, a
// note, and overrides for categories and drinks. Until one is saved, a backend answers the starting one.
import { describe, expect, it } from 'vitest';
import { addCategory, categoryAt } from '../support/categories.ts';
import { addCocktail, classicAt } from '../support/cocktails.ts';
import { expectStatus } from '../support/expect-status.ts';
import { expectValidationFailed } from '../support/expect-validation-failed.ts';
import {
  adminHappyHour,
  NO_WEEK,
  saveHappyHour,
  STARTING_HAPPY_HOUR,
  WEEKDAY_HAPPY_HOUR,
  withChanges,
} from '../support/happy-hour.ts';
import { asAdmin } from '../support/test-backend.ts';

describe('GET /admin/happy-hour', () => {
  it('gives the starting happy hour until one is saved: on, 18:00–20:00 every night, 50 %, no note, no overrides', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.get('/admin/happy-hour').set('Authorization', authorization);

    expectStatus(response, 200);
    expect(response.body).toEqual(STARTING_HAPPY_HOUR);
  });

  it('gives it as last saved', async () => {
    const { api } = await asAdmin();
    await saveHappyHour(api, WEEKDAY_HAPPY_HOUR);

    expect(await adminHappyHour(api)).toEqual(WEEKDAY_HAPPY_HOUR);
  });

  it('is never kept by a browser or a cache on the way', async () => {
    const { api, authorization } = await asAdmin();

    const response = await api.get('/admin/happy-hour').set('Authorization', authorization);

    expect(response.headers['cache-control']).toBe('no-store');
  });
});

describe('PUT /admin/happy-hour', () => {
  it('saves one, whole: off, the nights of three weekdays (one past midnight, one after it), a main percentage, a note, an override for a category and one for a cocktail', async () => {
    const { api, authorization } = await asAdmin();
    const shots = await addCategory(api, categoryAt('shots', 'shots-here', 1));
    const negroni = await addCocktail(api, classicAt('negroni', 1));
    const wanted = withChanges(WEEKDAY_HAPPY_HOUR, { categories: { [shots.id]: 0 }, drinks: { [negroni.id]: 60 } });

    const response = await api.put('/admin/happy-hour').set('Authorization', authorization).send(wanted);

    expectStatus(response, 200);
    expect(response.body).toEqual(wanted);
    expect(await adminHappyHour(api)).toEqual(wanted);
  });

  it('replaces the one before whole: a night, an override or the note left out of the new one is gone', async () => {
    const { api } = await asAdmin();
    const negroni = await addCocktail(api, classicAt('negroni', 1));
    await saveHappyHour(api, withChanges(WEEKDAY_HAPPY_HOUR, { drinks: { [negroni.id]: 60 } }));
    const changed = { ...STARTING_HAPPY_HOUR, week: NO_WEEK, discountPercent: 10 };

    await saveHappyHour(api, changed);

    expect(await adminHappyHour(api)).toEqual(changed);
  });

  it('keeps the main percentage and the overrides at their ends: 1 and 100, 0 and 100', async () => {
    const { api } = await asAdmin();
    const negroni = await addCocktail(api, classicAt('negroni', 1));
    const tarator = await addCocktail(api, classicAt('martini', 2));

    const saved = await saveHappyHour(api, {
      ...STARTING_HAPPY_HOUR,
      discountPercent: 100,
      categories: { classic: 0, signature: 100 },
      drinks: { [negroni.id]: 0, [tarator.id]: 100 },
    });

    expect(saved).toMatchObject({
      discountPercent: 100,
      categories: { classic: 0, signature: 100 },
      drinks: { [negroni.id]: 0, [tarator.id]: 100 },
    });
    expect((await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, discountPercent: 1 })).discountPercent).toBe(1);
  });

  it('allows no night at all, on or off', async () => {
    const { api } = await asAdmin();

    expect(await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, week: NO_WEEK })).toMatchObject({ on: true, week: NO_WEEK });
  });

  it('allows a night on a night the bar is closed, or past closing: it is not tied to the hours', async () => {
    const { api } = await asAdmin();
    const wanted = { ...STARTING_HAPPY_HOUR, week: { ...NO_WEEK, monday: { from: '04:00', to: '05:00' }, sunday: { from: '12:00', to: '14:00' } } };

    expect(await saveHappyHour(api, wanted)).toEqual(wanted);
  });

  it('keeps a note in both languages, and takes it away with null', async () => {
    const { api } = await asAdmin();

    expect((await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, note: { bg: 'Само на бара', en: 'At the bar only' } })).note).toEqual({
      bg: 'Само на бара',
      en: 'At the bar only',
    });
    expect((await saveHappyHour(api, STARTING_HAPPY_HOUR)).note).toBeNull();
  });

  describe('refuses what it cannot keep with 400 VALIDATION_FAILED, naming each field', () => {
    const week = (changes: object) => ({ ...STARTING_HAPPY_HOUR.week, ...changes });
    const { friday: _friday, ...withoutFriday } = STARTING_HAPPY_HOUR.week;
    const { on: _on, ...withoutOn } = STARTING_HAPPY_HOUR;

    it.each([
      ['a night from 10:00 to 12:00', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '10:00', to: '12:00' } }) }, ['week.friday']],
      ['a night that ends before it starts', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '20:00', to: '18:00' } }) }, ['week.friday']],
      ['a night that ends when it starts', { ...STARTING_HAPPY_HOUR, week: week({ monday: { from: '18:00', to: '18:00' } }) }, ['week.monday']],
      ['a night that starts after midnight and ends in the evening', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '01:00', to: '23:00' } }) }, ['week.friday']],
      ['a time that is not HH:MM', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '6pm', to: '20:00' } }) }, ['week.friday.from']],
      ['a time without its leading zero', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '18:00', to: '9:00' } }) }, ['week.friday.to']],
      ['a night with only one time', { ...STARTING_HAPPY_HOUR, week: week({ friday: { from: '18:00' } }) }, ['week.friday.to']],
      ['a weekday left out, rather than null', { ...STARTING_HAPPY_HOUR, week: withoutFriday }, ['week.friday']],
      ['no week', { ...STARTING_HAPPY_HOUR, week: undefined }, ['week']],
      ['a main percentage of 0', { ...STARTING_HAPPY_HOUR, discountPercent: 0 }, ['discountPercent']],
      ['a main percentage of 101', { ...STARTING_HAPPY_HOUR, discountPercent: 101 }, ['discountPercent']],
      ['a main percentage that is not a whole number', { ...STARTING_HAPPY_HOUR, discountPercent: 12.5 }, ['discountPercent']],
      ['a main percentage as text', { ...STARTING_HAPPY_HOUR, discountPercent: '50%' }, ['discountPercent']],
      ['a category override of -1', { ...STARTING_HAPPY_HOUR, categories: { classic: -1 } }, ['categories.classic']],
      ['a category override of 101', { ...STARTING_HAPPY_HOUR, categories: { signature: 101 } }, ['categories.signature']],
      ['a drink override of 2.5', { ...STARTING_HAPPY_HOUR, drinks: { 'some-id': 2.5 } }, ['drinks.some-id']],
      ['a drink override of 101', { ...STARTING_HAPPY_HOUR, drinks: { 'some-id': 101 } }, ['drinks.some-id']],
      ['a drink override as text', { ...STARTING_HAPPY_HOUR, drinks: { 'some-id': '40' } }, ['drinks.some-id']],
      ['a note in Bulgarian only', { ...STARTING_HAPPY_HOUR, note: { bg: 'Само на бара' } }, ['note.en']],
      ['a note in English only', { ...STARTING_HAPPY_HOUR, note: { en: 'At the bar only' } }, ['note.bg']],
      ['a note with a blank language', { ...STARTING_HAPPY_HOUR, note: { bg: 'Само на бара', en: '  ' } }, ['note.en']],
      ['a note over 200 characters', { ...STARTING_HAPPY_HOUR, note: { bg: 'б'.repeat(201), en: 'ok' } }, ['note']],
      ['the note left out, rather than null', { ...STARTING_HAPPY_HOUR, note: undefined }, ['note']],
      ['the switch as text', { ...STARTING_HAPPY_HOUR, on: 'yes' }, ['on']],
      ['the switch left out', withoutOn, ['on']],
      ['nothing at all', {}, ['on', 'week', 'discountPercent', 'note', 'categories', 'drinks']],
    ])('%s', async (_case, body, fields) => {
      const { api, authorization } = await asAdmin();

      const response = await api.put('/admin/happy-hour').set('Authorization', authorization).send(body);

      expectValidationFailed(response, fields);
    });

    it('and keeps the happy hour as it was', async () => {
      const { api, authorization } = await asAdmin();
      await saveHappyHour(api, WEEKDAY_HAPPY_HOUR);

      const response = await api
        .put('/admin/happy-hour')
        .set('Authorization', authorization)
        .send({ ...STARTING_HAPPY_HOUR, discountPercent: 0 });

      expectStatus(response, 400);
      expect(await adminHappyHour(api)).toEqual(WEEKDAY_HAPPY_HOUR);
    });

    it('lists every problem at once', async () => {
      const { api, authorization } = await asAdmin();

      const response = await api
        .put('/admin/happy-hour')
        .set('Authorization', authorization)
        .send({ ...STARTING_HAPPY_HOUR, discountPercent: 0, week: week({ friday: { from: '10:00', to: '12:00' } }), note: { bg: 'x' } });

      expectValidationFailed(response, ['discountPercent', 'week.friday', 'note.en']);
    });
  });
});

describe('an override of a category or a drink that is gone', () => {
  it('is dropped when saved: an id the menu does not have is never kept', async () => {
    const { api } = await asAdmin();
    const negroni = await addCocktail(api, classicAt('negroni', 1));
    const shots = await addCategory(api, categoryAt('shots', 'shots-here', 1));
    const [shot] = shots.items;

    const saved = await saveHappyHour(api, {
      ...STARTING_HAPPY_HOUR,
      categories: { classic: 20, signature: 30, [shots.id]: 0, 'no-such-category': 10 },
      drinks: { [negroni.id]: 60, [shot!.id]: 70, 'no-such-drink': 10 },
    });

    expect(saved.categories).toEqual({ classic: 20, signature: 30, [shots.id]: 0 });
    expect(saved.drinks).toEqual({ [negroni.id]: 60, [shot!.id]: 70 });
  });

  it('is gone from the next read once the Category or the drink is deleted, with nothing else changed', async () => {
    const { api, authorization } = await asAdmin();
    const negroni = await addCocktail(api, classicAt('negroni', 1));
    const martini = await addCocktail(api, classicAt('martini', 2));
    const shots = await addCategory(api, categoryAt('shots', 'shots-here', 1));
    const [shot] = shots.items;
    const wanted = {
      ...WEEKDAY_HAPPY_HOUR,
      categories: { [shots.id]: 0 },
      drinks: { [negroni.id]: 60, [martini.id]: 20, [shot!.id]: 10 },
    };
    await saveHappyHour(api, wanted);

    expectStatus(await api.delete(`/admin/cocktails/${negroni.id}`).set('Authorization', authorization), 204);
    expectStatus(await api.delete(`/admin/categories/${shots.id}`).set('Authorization', authorization), 204);

    expect(await adminHappyHour(api)).toEqual({ ...wanted, categories: {}, drinks: { [martini.id]: 20 } });
    const published = await api.get('/public/happy-hour');
    expect(published.body).toEqual({ ...wanted, categories: {}, drinks: { [martini.id]: 20 } });
  });

  it('is kept for a drink that is only hidden, which may be shown again', async () => {
    const { api } = await asAdmin();
    const hidden = await addCocktail(api, classicAt('negroni', 1, { hidden: true }));

    const saved = await saveHappyHour(api, { ...STARTING_HAPPY_HOUR, drinks: { [hidden.id]: 60 } });

    expect(saved.drinks).toEqual({ [hidden.id]: 60 });
  });
});

describe('without a token', () => {
  it.each([
    ['GET', '/admin/happy-hour'],
    ['PUT', '/admin/happy-hour'],
  ] as const)('%s %s answers 401 LOGIN_REQUIRED and changes nothing', async (method, path) => {
    const { api } = await asAdmin();
    await saveHappyHour(api, WEEKDAY_HAPPY_HOUR);

    const response = await api[method === 'GET' ? 'get' : 'put'](path).send(STARTING_HAPPY_HOUR);

    expectStatus(response, 401);
    expect(response.body).toEqual({ code: 'LOGIN_REQUIRED', message: expect.any(String) });
    expect(await adminHappyHour(api)).toEqual(WEEKDAY_HAPPY_HOUR);
  });
});
