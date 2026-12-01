import type { Request, Response } from 'express';
import multer from 'multer';
import type { z } from 'zod';
import { HttpError } from '../errors/http-error.ts';
import { parseBody } from '../validation.ts';

/** The largest photo taken, in bytes: 10 MB, with room to spare for a full-size phone photo. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/**
 * The longest text field taken, in bytes: 100 kB, as much as a whole JSON body may hold (express.json's limit), so
 * details sent with a photo are held to the size the same details sent alone are.
 */
const MAX_FIELD_BYTES = 100 * 1024;

/** The form field the photo comes in; its alt text comes in `alt.bg` and `alt.en`. */
const FILE_FIELD = 'file';

/**
 * The form field the details come in, with their photo (a Cocktail's, a Special night's): the same JSON as a body
 * without one, as text.
 */
const DETAILS_FIELD = 'details';

// multer reads a multipart/form-data body: the file into memory (it is at most MAX_PHOTO_BYTES, and goes straight on
// to sharp), the other fields as text. Its limits stop a body that is too big as it streams in, before it is read.
// A file in a field of another name is passed over unread rather than refused on sight, so the form is read to its
// end and the body's schema can name every field that is missing: `file`, and the alt text too when it is.
const readMultipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 10, fieldSize: MAX_FIELD_BYTES },
  fileFilter: (_request, file, keep) => keep(null, file.fieldname === FILE_FIELD),
}).any();

/** A form upload as it was read: its text fields, and the photo's bytes (undefined when it has none). */
interface ReadForm {
  readonly fields: Record<string, unknown>;
  readonly photo: Buffer | undefined;
}

/**
 * Reads a form upload rather than JSON. A body of another kind is left unread: no fields and no photo, so the body's
 * schema names what is missing. What goes wrong while reading is thrown as an HttpError in the API's shared format,
 * never in multer's own words.
 */
function readForm(request: Request, response: Response): Promise<ReadForm> {
  return new Promise((resolve, reject) => {
    readMultipart(request, response, (error: unknown) => {
      if (error) {
        reject(uploadRefusal(error));
        return;
      }
      // Only a file in FILE_FIELD is kept, and at most one is taken, so this is the photo, or undefined.
      const [photo] = Array.isArray(request.files) ? request.files : [];
      resolve({ fields: request.body ?? {}, photo: photo?.buffer });
    });
  });
}

/** The photo and its alt text, gathered from the two text fields (a form has no nested fields) into `{ bg, en }`. */
const photoOf = ({ fields, photo }: ReadForm) => ({ file: photo, alt: { bg: fields['alt.bg'], en: fields['alt.en'] } });

/**
 * Reads the body of PUT /admin/cocktails/:id/photo, a form upload, and returns it as PhotoUploadBody (photo-body.ts)
 * checks it: the photo's bytes, and its alt text as the `{ bg, en }` every LocalizedText is sent as.
 */
export async function readPhotoUpload(request: Request, response: Response): Promise<unknown> {
  return photoOf(await readForm(request, response));
}

/**
 * Reads the body of a route that takes details with a photo in one form upload (POST /admin/cocktails and PUT
 * /admin/cocktails/:id sent with a photo; POST /admin/special-nights and PUT /admin/special-nights/:id with a Banner),
 * and returns it as the route's upload body checks it (CocktailUploadBody, SpecialNightUploadBody): the details from
 * the JSON text in `details`, next to the photo and its alt text, so every field is named as it is in a JSON body.
 * Details that aren't JSON text of an object read as none, and the schema then names each field as missing.
 */
export async function readDetailsUpload(request: Request, response: Response): Promise<unknown> {
  const form = await readForm(request, response);
  return { ...detailsIn(form.fields[DETAILS_FIELD]), ...photoOf(form) };
}

/**
 * Reads the body of a route that takes details as JSON, or the same details with a photo as one form upload (POST
 * /admin/cocktails, PUT /admin/cocktails/:id, PUT /admin/special-nights/:id), and checks it by the schema for the way
 * it came: `json` for JSON, `upload` for a form upload, as readDetailsUpload reads it. Each schema hands over what its
 * use case takes, so the route passes it on as it is.
 */
export async function readJsonOrUpload<Json extends z.ZodType, Upload extends z.ZodType>(
  request: Request,
  response: Response,
  { json, upload }: { readonly json: Json; readonly upload: Upload },
): Promise<z.infer<Json> | z.infer<Upload>> {
  if (!request.is('multipart/form-data')) return parseBody(json, request.body);
  return parseBody(upload, await readDetailsUpload(request, response));
}

function detailsIn(text: unknown): object {
  if (typeof text !== 'string') return {};
  try {
    const details: unknown = JSON.parse(text);
    return typeof details === 'object' && details !== null && !Array.isArray(details) ? details : {};
  } catch {
    return {};
  }
}

function uploadRefusal(error: unknown): HttpError {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new HttpError(413, { code: 'PHOTO_TOO_LARGE', message: 'The photo is larger than 10 MB. Choose a smaller one.' });
    }
    // A text field longer than a whole JSON body may be is answered as such a body is.
    if (error.code === 'LIMIT_FIELD_VALUE') {
      return new HttpError(413, { code: 'BODY_TOO_LARGE', message: `The field "${error.field}" is larger than 100 kB.` });
    }
    const message = `Send one photo, in the field "${FILE_FIELD}", and its alt text in "alt.bg" and "alt.en".`;
    const details = [{ field: error.field ?? FILE_FIELD, message }];
    return new HttpError(400, { code: 'VALIDATION_FAILED', message, details });
  }
  // Anything else is a form that doesn't parse: cut short, or a broken boundary.
  return new HttpError(400, { code: 'UNREADABLE_BODY', message: 'The upload could not be read.' });
}
