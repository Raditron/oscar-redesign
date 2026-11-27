/**
 * Orders two things by their ids: an order that means nothing, but is the same on every load. Lists that put things in
 * a meaningful order (by date, by position) use it to settle the ones left equal, so what guests and the admin panel
 * see never shuffles while the content doesn't.
 */
export function byId(a: { readonly id: string }, b: { readonly id: string }): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
