/**
 * MongoDB's code for a write refused because the key it names is taken: a document with that `_id` (or that value of a
 * unique field) is there already. The one place it is written down: the repositories and the photo move each ask it.
 */
export const DUPLICATE_KEY = 11000;
