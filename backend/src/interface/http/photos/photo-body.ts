import { z } from 'zod';
import { localizedText } from '../body-fields.ts';

/**
 * The fields of a photo's form upload, required both, so one 400 names every one that is missing: the photo, as
 * readPhotoUpload hands it over, and its alt text.
 */
export const PHOTO_UPLOAD_FIELDS = {
  file: z.instanceof(Buffer, { error: 'Choose the photo: a JPEG, PNG or WebP file of up to 10 MB.' }),
  alt: localizedText('alt text of the photo'),
};

/** The body of PUT /admin/cocktails/:id/photo: the photo and its alt text. */
export const PhotoUploadBody = z.object(PHOTO_UPLOAD_FIELDS);

/** The body of PUT /admin/cocktails/:id/photo/alt: new words for the photo, `{ bg, en }`, as JSON. */
export const PhotoAltBody = localizedText('alt text of the photo');
