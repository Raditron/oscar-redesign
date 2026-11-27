import type { Request, Response } from 'express';
import multer from 'multer';
import { HttpError } from '../errors/http-error.ts';

/** The largest photo taken, in bytes: 10 MB, with room to spare for a full-size phone photo. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** The form field the photo comes in; its alt text comes in `alt.bg` and `alt.en`. */
const FILE_FIELD = 'file';

// multer reads a multipart/form-data body: the file into memory (it is at most MAX_PHOTO_BYTES, and goes straight on
// to sharp), the other fields as text. Its limits stop a body that is too big as it streams in, before it is read.
// A file in a field of another name is passed over unread rather than refused on sight, so the form is read to its
// end and PhotoUploadBody can name every field that is missing: `file`, and the alt text too when it is.
const readMultipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 10, fieldSize: 10 * 1024 },
  fileFilter: (_request, file, keep) => keep(null, file.fieldname === FILE_FIELD),
}).any();

/**
 * Reads the body of PUT /admin/cocktails/:id/photo, a form upload rather than JSON, and returns it as PhotoUploadBody
 * (photo-body.ts) checks it: the photo's bytes, and its alt text gathered from the two text fields (`alt.bg`,
 * `alt.en`: a form has no nested fields) into the `{ bg, en }` every LocalizedText is sent as. A body of another kind
 * is left unread, and PhotoUploadBody then names what is missing. What goes wrong while reading is thrown as an HttpError in the API's
 * shared format, never in multer's own words.
 */
export function readPhotoUpload(request: Request, response: Response): Promise<unknown> {
  return new Promise((resolve, reject) => {
    readMultipart(request, response, (error: unknown) => {
      if (error) {
        reject(uploadRefusal(error));
        return;
      }
      const fields: Record<string, unknown> = request.body ?? {};
      // Only a file in FILE_FIELD is kept, and at most one is taken, so this is the photo, or undefined.
      const [photo] = Array.isArray(request.files) ? request.files : [];
      resolve({ file: photo?.buffer, alt: { bg: fields['alt.bg'], en: fields['alt.en'] } });
    });
  });
}

function uploadRefusal(error: unknown): HttpError {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new HttpError(413, { code: 'PHOTO_TOO_LARGE', message: 'The photo is larger than 10 MB. Choose a smaller one.' });
    }
    const message = `Send one photo, in the field "${FILE_FIELD}", and its alt text in "alt.bg" and "alt.en".`;
    const details = [{ field: error.field ?? FILE_FIELD, message }];
    return new HttpError(400, { code: 'VALIDATION_FAILED', message, details });
  }
  // Anything else is a form that doesn't parse: cut short, or a broken boundary.
  return new HttpError(400, { code: 'UNREADABLE_BODY', message: 'The upload could not be read.' });
}
