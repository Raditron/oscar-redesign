import { z } from 'zod';
import { localizedText } from '../body-fields.ts';
import { PHOTO_UPLOAD_FIELDS } from '../photos/photo-body.ts';

/**
 * A Special night's details as the admin panel sends them: its title, and its short text, or null for none. Both are
 * LocalizedTexts, so neither may be blank in either language. (#48 adds the menu here.)
 */
const DETAILS_FIELDS = {
  title: localizedText('title'),
  shortText: localizedText('short text').nullable(),
};

/**
 * The body of PUT /admin/special-nights/:id sent as JSON: the details, and the alt text of the Banner the night keeps,
 * `{ title, shortText, alt }`. The alt text is required, as it is with a new Banner: whatever the form shows in its
 * boxes is saved, the same file described anew or as it was.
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
