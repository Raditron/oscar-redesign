import { z } from 'zod';
import type { CategoryDetails } from '../../../domain/categories/category.ts';
import { parseSection, SECTIONS } from '../../../domain/categories/section.ts';
import { localizedText, parsedText, position, slug } from '../body-fields.ts';
import { menuItems } from '../menu-items/menu-item-body.ts';

/** What to tell the Admin about each field, shown next to it when it is missing or is not the kind of value wanted. */
const MESSAGES = {
  section: `Enter the section: ${SECTIONS.join(', ')}.`,
} as const;

/**
 * The body of POST /admin/categories and PUT /admin/categories/:id: a Category's details as the admin panel sends
 * them, its items included, since a save replaces the whole Category.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`items.1.price`), and a body
 * that passes is turned into domain values here, at the edge. A slug, a section and a position are parsed by their own
 * domain code, and an item listed twice is refused by the MenuItems' own rule (menu-items/menu-item-body.ts), so each
 * rule and its message are the domain's. What no schema can see, an item id the Category doesn't have, the Category
 * refuses when it is edited (UnknownMenuItemError), and toHttpError puts that refusal on the item's id too.
 */
export const CategoryBody = z
  .object({
    slug,
    section: parsedText(MESSAGES.section, parseSection),
    name: localizedText('name'),
    // Null for none, never a missing field.
    servingSize: localizedText('serving size').nullable(),
    position,
    items: menuItems,
  })
  .transform((details): CategoryDetails => details);
