import { z } from 'zod';
import { localizedText } from '../body-fields.ts';

/**
 * The body of PUT /admin/cocktails/:id/photo, as readPhotoUpload hands it over from the form upload: the photo and its
 * alt text, both required, so one 400 names every field that is missing.
 */
export const PhotoUploadBody = z.object({
  file: z.instanceof(Buffer, { error: 'Choose the photo: a JPEG, PNG or WebP file of up to 10 MB.' }),
  alt: localizedText('alt text of the photo'),
});

/** The body of PUT /admin/cocktails/:id/photo/alt: new words for the photo, `{ bg, en }`, as JSON. */
export const PhotoAltBody = localizedText('alt text of the photo');
