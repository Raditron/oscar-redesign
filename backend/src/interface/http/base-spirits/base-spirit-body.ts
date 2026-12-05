import { z } from 'zod';
import type { BaseSpiritDetails } from '../../../domain/base-spirits/base-spirit.ts';
import { localizedText, position } from '../body-fields.ts';

/**
 * The body of POST /admin/base-spirits and PUT /admin/base-spirits/:id (#58): a Base spirit's name in both languages,
 * and its position. A move in the list is a PUT with the new position, as a Category's is.
 *
 * zod checks every field at once, so one 400 lists every problem, each with its field (`name.en`), and a body that
 * passes is turned into domain values here, at the edge: the name as a LocalizedText, the position by its own domain
 * code.
 */
export const BaseSpiritBody = z
  .object({ name: localizedText('name'), position })
  .transform((details): BaseSpiritDetails => details);
