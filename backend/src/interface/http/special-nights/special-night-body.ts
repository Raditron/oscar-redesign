import { z } from 'zod';
import {
  DuplicatePickError,
  NightPriceOnCategoryError,
  parsePickKind,
  PICK_KINDS,
  refuseBrokenPicks,
  refuseRepeatedGroups,
  type SpecialNightMenuDetails,
  type OwnGroupDetails,
  type Pick,
} from '../../../domain/special-nights/special-night-menu.ts';
import { eachIdOnce, localizedText, money, nonBlank, parsedText } from '../body-fields.ts';
import { menuItems } from '../menu-items/menu-item-body.ts';
import { PHOTO_UPLOAD_FIELDS } from '../photos/photo-body.ts';

/** What to tell the Admin about each field of the menu, shown next to it when it is missing or not the kind of value wanted. */
const MESSAGES = {
  menu: 'Enter the menu: its own groups and its picks, each a list, empty if there are none yet.',
  ownGroups: 'Enter the own groups as a list, empty if there are none.',
  ownGroup: 'Enter the group: its id (null for a new one), name, serving size and items.',
  groupId: "Enter the group's id, or null for a new group.",
  picks: 'Enter the picks as a list, empty if there are none.',
  pick: 'Enter the pick: what it is of, its id, and its night price.',
  kind: `Enter what it picks: a ${PICK_KINDS.join(' or a ')}.`,
  pickId: 'Enter the id of the cocktail or category it picks.',
  nightPrice: "Enter the night price in whole euro cents (800 for 8 €), or null for the cocktail's own price.",
  showsRegularMenu: 'Enter true or false: whether the regular menu shows too, under the night’s own.',
} as const;

const ownGroup = z
  .object(
    {
      // Which of the night's groups this is, or null for a new one. Null is explicit: a missing id is a mistake.
      id: z.string({ error: MESSAGES.groupId }).nullable(),
      name: localizedText('name'),
      servingSize: localizedText('serving size').nullable(),
      items: menuItems,
    },
    { error: MESSAGES.ownGroup },
  )
  .transform((group): OwnGroupDetails => group);

const pick = z
  .object(
    {
      kind: parsedText(MESSAGES.kind, parsePickKind),
      id: nonBlank(MESSAGES.pickId),
      // A picked Category's must be null: the menu's own rule says so (picksItCanHave, below), on this field.
      nightPrice: money(MESSAGES.nightPrice).nullable(),
    },
    { error: MESSAGES.pick },
  )
  .transform((picked): Pick => picked);

/**
 * Asks the menu's own rules about its Picks, and puts a refusal on the field that breaks it: a Night price on a picked
 * Category on that Pick's `nightPrice`, the same Cocktail or Category picked twice on the second one's `id`.
 */
function picksItCanHave(picks: readonly Pick[], context: z.core.$RefinementCtx<readonly Pick[]>): void {
  try {
    refuseBrokenPicks(picks);
  } catch (error) {
    if (error instanceof NightPriceOnCategoryError) {
      context.addIssue({ code: 'custom', message: error.message, input: picks, path: [error.pick, 'nightPrice'] });
    } else if (error instanceof DuplicatePickError) {
      context.addIssue({ code: 'custom', message: error.message, input: picks, path: [error.index, 'id'] });
    } else {
      throw error;
    }
  }
}

/**
 * A night's menu as the admin panel sends it: its Own groups (each with its id or null, and its MenuItems, as a
 * Category's are sent) and its Picks (`{ kind, id, nightPrice }`), each list in the Admin's order. Both lists are
 * required, and may be empty. A group listed twice is refused by the menu's own rule (refuseRepeatedGroups), on the
 * second one's id (`menu.ownGroups.1.id`). What no schema can see, an id the night doesn't have, the night refuses when
 * it is edited (UnknownOwnGroupError, UnknownOwnItemError), and so does the service a Pick of something not on the
 * regular menu (UnknownPickError); toHttpError puts each refusal on its id.
 */
const specialNightMenu = z
  .object(
    {
      ownGroups: z.array(ownGroup, { error: MESSAGES.ownGroups }).superRefine(eachIdOnce(refuseRepeatedGroups)),
      picks: z.array(pick, { error: MESSAGES.picks }).superRefine(picksItCanHave),
    },
    { error: MESSAGES.menu },
  )
  .transform((menu): SpecialNightMenuDetails => menu);

/**
 * A Special night's details as the admin panel sends them: its title, its short text or null for none, its menu, and
 * (#59) whether it shows the regular menu too. The title and the short text are LocalizedTexts, so neither may be blank
 * in either language. The switch may be left out: the admin panel from before #59, which the bar may still have once
 * the backend is deployed (the site goes up apart from it), doesn't send it. What a Save without it means is the use
 * case's (SentDetails): a new night is off, a change keeps what the night has.
 */
const DETAILS_FIELDS = {
  title: localizedText('title'),
  shortText: localizedText('short text').nullable(),
  menu: specialNightMenu,
  showsRegularMenu: z.boolean({ error: MESSAGES.showsRegularMenu }).optional(),
};

/**
 * The body of PUT /admin/special-nights/:id sent as JSON: the details, and the alt text of the Banner the night keeps,
 * `{ title, shortText, menu, showsRegularMenu, alt }`. The alt text is required, as it is with a new Banner: whatever
 * the form shows in its boxes is saved, the same file described anew or as it was.
 */
export const SpecialNightBody = z.object({ ...DETAILS_FIELDS, alt: PHOTO_UPLOAD_FIELDS.alt }).transform(({ alt, ...details }) => ({
  details,
  banner: { alt },
}));

/**
 * The body of POST /admin/special-nights and PUT /admin/special-nights/:id sent with a Banner, a form upload, as
 * readDetailsUpload hands it over: the details, and the Banner with its alt text (photos/photo-body.ts), all checked
 * at once, by the same field names as JSON, so one 400 names every problem. A night always has a Banner, so a new one
 * without its file is refused here, naming `file`.
 */
export const SpecialNightUploadBody = z.object({ ...DETAILS_FIELDS, ...PHOTO_UPLOAD_FIELDS }).transform(({ file, alt, ...details }) => ({
  details,
  banner: { bytes: file, alt },
}));
