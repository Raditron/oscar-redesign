// The HappyHour for the tests, saved and read back through the admin API, the way the admin panel does: never written to
// or read from the database directly. Written out here rather than taken from the backend or the seed, so a test's
// expectations never come from the code it checks.
import { expectStatus } from './expect-status.ts';
import { logInAsAdmin, type LocalizedTextJson, type TestApi } from './test-backend.ts';

/** The window of one night, as the API takes and gives it: null for a night with none. */
export type NightJson = { readonly from: string; readonly to: string } | null;

/** The HappyHour as the API takes and gives it (#65, H11). */
export interface HappyHourJson {
  readonly on: boolean;
  readonly week: Readonly<Record<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday', NightJson>>;
  readonly discountPercent: number;
  readonly note: LocalizedTextJson | null;
  readonly categories: Readonly<Record<string, number>>;
  readonly drinks: Readonly<Record<string, number>>;
}

const every = (night: NightJson): HappyHourJson['week'] => ({
  monday: night,
  tuesday: night,
  wednesday: night,
  thursday: night,
  friday: night,
  saturday: night,
  sunday: night,
});

/** A week with no night. */
export const NO_WEEK = every(null);

/** The happy hour a bar starts with when it has never had another: 18:00–20:00 every night, 50 %, no note, no overrides. */
export const STARTING_HAPPY_HOUR: HappyHourJson = {
  on: true,
  week: every({ from: '18:00', to: '20:00' }),
  discountPercent: 50,
  note: null,
  categories: {},
  drinks: {},
};

/**
 * The happy hour of #66's acceptance: off; Wednesday 18:00–20:00, Friday 23:00–01:00, Saturday 00:30–01:30; main 40 %; a
 * note. The overrides depend on the ids of the test's own menu, so a test adds them.
 */
export const WEEKDAY_HAPPY_HOUR: HappyHourJson = {
  on: false,
  week: {
    ...NO_WEEK,
    wednesday: { from: '18:00', to: '20:00' },
    friday: { from: '23:00', to: '01:00' },
    saturday: { from: '00:30', to: '01:30' },
  },
  discountPercent: 40,
  note: { bg: 'Само на бара', en: 'At the bar only' },
  categories: {},
  drinks: {},
};

/** The happy hour with the changes, as the admin panel would send it. */
export const withChanges = (happyHour: HappyHourJson, changes: Partial<HappyHourJson>): HappyHourJson => ({ ...happyHour, ...changes });

/** Saves the HappyHour as an Admin would, and returns it as the backend answered. */
export async function saveHappyHour(api: TestApi, happyHour: object): Promise<HappyHourJson> {
  const response = await api
    .put('/admin/happy-hour')
    .set('Authorization', `Bearer ${await logInAsAdmin(api)}`)
    .send(happyHour);
  expectStatus(response, 200);
  return response.body;
}

/** The HappyHour as GET /admin/happy-hour gives it. */
export async function adminHappyHour(api: TestApi): Promise<HappyHourJson> {
  const response = await api.get('/admin/happy-hour').set('Authorization', `Bearer ${await logInAsAdmin(api)}`);
  expectStatus(response, 200);
  return response.body;
}

/** The HappyHour as guests get it, with no token. */
export async function publicHappyHour(api: TestApi): Promise<HappyHourJson> {
  const response = await api.get('/public/happy-hour');
  expectStatus(response, 200);
  return response.body;
}
