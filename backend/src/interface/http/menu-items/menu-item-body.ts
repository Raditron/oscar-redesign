// MenuItems in a request body: what the Categories' and the Special nights' bodies share, since a Category's items and
// a Special night's Own group's (#48) are sent the same way, and kept by the same rules.
import { z } from 'zod';
import { refuseRepeatedItems, type MenuItemDetails } from '../../../domain/categories/category.ts';
import { eachIdOnce, localizedText, money } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  items: 'Enter the items as a list, empty if there are none yet.',
  item: 'Enter the item: its id (null for a new one), name, note, price and whether it is hidden.',
  itemId: "Enter the item's id, or null for a new item.",
  price: 'Enter the price in whole euro cents (700 for 7 €), or null while it is unconfirmed.',
  hidden: 'Enter true or false: whether the item is left off the public site.',
} as const;

const menuItem = z
  .object(
    {
      // Which of its list's items this is, or null for a new one. Null is explicit: a missing id is a mistake.
      id: z.string({ error: MESSAGES.itemId }).nullable(),
      name: localizedText('name'),
      note: localizedText('note').nullable(),
      price: money(MESSAGES.price).nullable(),
      hidden: z.boolean({ error: MESSAGES.hidden }),
    },
    { error: MESSAGES.item },
  )
  .transform((item): MenuItemDetails => item);

/**
 * A list of MenuItems as the admin panel sends it, each with its id or null: a Category's items, or a Special night's
 * Own group's. An item listed twice is refused by the MenuItems' own rule (refuseRepeatedItems), on the second one's id
 * (`items.3.id`). What no schema can see, an item id the list doesn't have, its Category or night refuses when it is
 * edited.
 */
export const menuItems = z.array(menuItem, { error: MESSAGES.items }).superRefine(eachIdOnce(refuseRepeatedItems));
