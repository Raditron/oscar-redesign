// sharp's part of keeping a photo: judging an image by its own bytes, and making an upload ready for the site. Kept apart
// from where the photo is stored, so the PhotoStore adapter and the photo migration judge an image the same way.
import sharp, { type Sharp } from 'sharp';
import { UnsupportedPhotoError } from '../../application/ports/photo-store.ts';

/**
 * The kinds of image an Admin may upload, as sharp names them from the file's own bytes, never from its name, and the
 * media type each is served as.
 */
const CONTENT_TYPES: ReadonlyMap<string, string> = new Map([
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
]);

/** What every photo made ready for the site is served as. */
export const WEBP = 'image/webp';

/**
 * The most pixels an upload may have before it is decoded: 100 million, past any phone's camera. A small file can
 * claim a huge size (a "decompression bomb"), and decoding it would take all the memory the backend has.
 */
const MAX_INPUT_PIXELS = 100_000_000;

/** WebP quality, from 1 to 100: past 80 the files grow and nobody sees the difference. */
const WEBP_QUALITY = 80;

/** An upload made ready for the site: a WebP file's bytes, and its size in pixels. */
export interface ReadyPhoto {
  readonly bytes: Buffer;
  readonly width: number;
  readonly height: number;
}

/**
 * The upload as the site shows it: turned upright as the camera held it, shrunk to at most `maxWidth` (never enlarged),
 * converted to sRGB and saved as WebP. Every bit of metadata is left behind, so a phone's EXIF data, the GPS position
 * where the photo was taken included, never reaches the site. Refuses with UnsupportedPhotoError anything but a JPEG,
 * PNG or WebP that decodes.
 */
export async function readyForTheSite({ upload, maxWidth }: { readonly upload: Uint8Array; readonly maxWidth: number }): Promise<ReadyPhoto> {
  const image = await acceptedImage(upload);
  if (image === null) throw new UnsupportedPhotoError();
  try {
    const { data, info } = await image.sharp
      .autoOrient()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, width: info.width, height: info.height };
  } catch {
    // A file whose header reads as an image but whose pixels don't decode (cut short, or too many pixels).
    throw new UnsupportedPhotoError();
  }
}

/**
 * The media type a file's bytes are served as when they are a JPEG, PNG or WebP image by their header, or null when
 * they are any other kind, or no image. The photo migration judges each file of a photos folder with it.
 */
export async function contentTypeOf(bytes: Uint8Array): Promise<string | null> {
  return (await acceptedImage(bytes))?.contentType ?? null;
}

/**
 * The upload, opened by sharp, and its media type, once its header says it is a JPEG, PNG or WebP; null otherwise.
 * Anything sharp can't read is treated the same way as an image of the wrong kind: bytes that are no image, and no
 * bytes at all (an empty file, which sharp refuses as soon as it is given it, before it reads anything).
 */
async function acceptedImage(upload: Uint8Array): Promise<{ sharp: Sharp; contentType: string } | null> {
  try {
    const image = sharp(upload, { limitInputPixels: MAX_INPUT_PIXELS });
    const { format } = await image.metadata();
    const contentType = CONTENT_TYPES.get(format);
    if (contentType !== undefined) return { sharp: image, contentType };
  } catch {
    // Not an image sharp can read: null below.
  }
  return null;
}
