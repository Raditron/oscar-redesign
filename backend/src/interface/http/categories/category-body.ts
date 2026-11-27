import { z } from 'zod';
import {
  DuplicateMenuItemError,
  refuseRepeatedItems,
  type CategoryDetails,
  type MenuItemDetails,
} from '../../../domain/categories/category.ts';
import { parseSection, SECTIONS } from '../../../domain/categories/section.ts';
import { localizedText, money, parsedText, position, slug } from '../body-fields.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  section: `Enter the section: ${SECTIONS.join(', ')}.`,
  items: 'Enter the items as a list, empty if there are none yet.',
  item: 'Enter the item: its id (null for a new one), name, note, price and whether it is hidden.',
  itemId: "Enter the item's id, or null for a new item.",
  price: 'Enter the price in whole euro cents (700 for 7 €), or null while it is unconfirmed.',
  hidden: 'Enter true or false: whether the item is left off the public site.',
} as const;

const menuItem = z
  .object(
    {
      // Which of the Category's items this is, or null for a new one. Null is explicit: a missing id is a mistake.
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
 * Asks the Category's own rule whether an item is listed twice, and puts its refusal on the id of the second listing
 * (`items.3.id`), where the admin panel shows it. Like every refinement, it runs once each item is readable.
 */
function eachItemOnce(items: readonly MenuItemDetails[], context: z.core.$RefinementCtx<readonly MenuItemDetails[]>): void {
  try {
    refuseRepeatedItems(items.map((item) => item.id));
  } catch (error) {
    if (!(error instanceof DuplicateMenuItemError)) throw error;
    context.addIssue({ code: 'custom', message: error.message, input: items, path: [error.index, 'id'] });
  }
}

/**
 * The body of POST /admin/categories and PUT /admin/categories/:id: a Category's details as the admin panel sends
 * them, its items included, since a save replaces the whole Category.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`items.1.price`), and a body
 * that passes is turned into domain values here, at the edge. A slug, a section and a position are parsed by their own
 * domain code, and an item listed twice is refused by the Category's own rule, so each rule and its message are the
 * domain's. What no schema can see, an item id the Category doesn't have, the Category refuses when it is edited
 * (UnknownMenuItemError), and toHttpError puts that refusal on the item's id too.
 */
export const CategoryBody = z
  .object({
    slug,
    section: parsedText(MESSAGES.section, parseSection),
    name: localizedText('name'),
    // Null for none, never a missing field.
    servingSize: localizedText('serving size').nullable(),
    position,
    items: z.array(menuItem, { error: MESSAGES.items }).superRefine(eachItemOnce),
  })
  .transform((details): CategoryDetails => details);
