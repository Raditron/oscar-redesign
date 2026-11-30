import type { AdminApi } from './admin-api.ts';
import type { SeedStep } from './seed-step.ts';

/**
 * `T` is one of the site's, as the step holds it; `Listed` is one the admin list already has, as far as `isSame`
 * reads it (the same as `T` unless said otherwise: the admin API gives back what it takes, plus an id).
 */
export interface CollectionStepOptions<T, Listed = T> {
  /** What it loads, in the words the seed reports: "events". */
  readonly name: string;
  /** The admin path that lists them (GET) and adds one (POST): "/admin/events". */
  readonly path: string;
  /** The site's content of this kind: the bodies POSTed to `path`, unless `add` says how one is added. */
  readonly content: readonly T[];
  /** Whether one already there is the same as one of the site's, so the seed skips it. */
  readonly isSame: (there: Listed, site: T) => boolean;
  /**
   * How one of the site's is added, when it takes more than POSTing it to `path` as JSON (the default): a Cocktail is
   * added with its photo, in one form upload.
   */
  readonly add?: (api: AdminApi, site: T) => Promise<void>;
}

/**
 * A step for a kind there are many of (Events, Categories, Cocktails): it has content when the admin list isn't
 * empty, and adds, one by one, the site's ones that match none already there. Each kind says what "the same" means
 * for it, and, when adding one takes more than a POST, how it is added.
 */
export function collectionStep<T, Listed = T>({
  name,
  path,
  content,
  isSame,
  add = async (api, site) => void (await api.post(path, site)),
}: CollectionStepOptions<T, Listed>): SeedStep {
  return {
    name,

    async hasContent(api) {
      const there = (await api.get(path)) as unknown[];
      return there.length > 0;
    },

    async load(api) {
      const there = (await api.get(path)) as Listed[];
      const missing = content.filter((site) => !there.some((existing) => isSame(existing, site)));
      for (const site of missing) await add(api, site);
      return { added: missing.length, skipped: content.length - missing.length };
    },
  };
}

/** For a kind with a Slug: one already there is the same when it has the same slug, whatever else an Admin changed. */
export const sameSlug = (there: { readonly slug: string }, site: { readonly slug: string }): boolean => there.slug === site.slug;
