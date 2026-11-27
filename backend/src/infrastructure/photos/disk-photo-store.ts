import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OutputInfo, type Sharp } from 'sharp';
import { UnsupportedPhotoError, type KeptPhoto, type PhotoStore } from '../../application/ports/photo-store.ts';

/** The widest a kept photo is, in pixels: twice the 560 CSS pixels the site shows one at, for sharp phone screens. */
const MAX_WIDTH = 1120;

/** The kinds of image an Admin may upload, as sharp names them from the file's own bytes, never from its name. */
const ACCEPTED_FORMATS: ReadonlySet<string> = new Set(['jpeg', 'png', 'webp']);

/**
 * The most pixels an upload may have before it is decoded: 100 million, past any phone's camera. A small file can
 * claim a huge size (a "decompression bomb"), and decoding it would take all the memory the backend has.
 */
const MAX_INPUT_PIXELS = 100_000_000;

/** WebP quality, from 1 to 100: past 80 the files grow and nobody sees the difference. */
const WEBP_QUALITY = 80;

/**
 * Adapter: the PhotoStore, as WebP files in one folder on the backend's own disk (PHOTOS_DIR), which the HTTP layer
 * serves at /photos/<file>. sharp makes each upload ready for the site: turned upright as the camera held it, shrunk
 * to at most MAX_WIDTH (never enlarged), converted to sRGB and saved as WebP. Every bit of metadata is left behind,
 * so a phone's EXIF data, the GPS position where the photo was taken included, never reaches the site.
 *
 * Each photo gets a random name that is never reused, so a file's content never changes, and the site's browsers can
 * keep one for a year without asking again.
 */
export class DiskPhotoStore implements PhotoStore {
  private readonly folder: string;
  private readonly log: ErrorLog;

  constructor(folder: string, log: ErrorLog) {
    this.folder = folder;
    this.log = log;
  }

  async keep(upload: Uint8Array): Promise<KeptPhoto> {
    const ready = await readyForTheSite(upload);
    const file = `${randomUUID()}.webp`;
    // 'wx': fail rather than write over a file that is already there, which a new random name never is.
    await writeFile(join(this.folder, file), ready.data, { flag: 'wx' });
    return { file, width: ready.info.width, height: ready.info.height };
  }

  async discard(file: string): Promise<void> {
    try {
      // force: a file that is already gone is no error.
      await rm(join(this.folder, file), { force: true });
    } catch (error) {
      // The disk refused (a file held open, no permission). The change that let go of the file stands; the file stays,
      // used by nothing, and is logged so whoever runs the host can remove it by hand.
      const message = `Could not remove the photo file ${file}. Nothing uses it: it can be removed from the photos folder by hand.`;
      this.log.error(message, error);
    }
  }
}

/**
 * Where the store reports a file it couldn't remove. The composition root hands it the backend's Logger, which has
 * this shape; it is declared here because infrastructure never imports the interface layer, where the Logger is.
 */
export interface ErrorLog {
  error(message: string, error: unknown): void;
}

/** The upload as the site shows it. Refuses with UnsupportedPhotoError anything but a JPEG, PNG or WebP that decodes. */
async function readyForTheSite(upload: Uint8Array): Promise<{ data: Buffer; info: OutputInfo }> {
  const image = await acceptedImage(upload);
  try {
    return await image
      .autoOrient()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
  } catch {
    // A file whose header reads as an image but whose pixels don't decode (cut short, or too many pixels).
    throw new UnsupportedPhotoError();
  }
}

/**
 * The upload, opened by sharp, once its header says it is a JPEG, PNG or WebP. Anything sharp can't read is refused
 * the same way as an image of the wrong kind: bytes that are no image, and no bytes at all (an empty file, which sharp
 * refuses as soon as it is given it, before it reads anything).
 */
async function acceptedImage(upload: Uint8Array): Promise<Sharp> {
  try {
    const image = sharp(upload, { limitInputPixels: MAX_INPUT_PIXELS });
    const { format } = await image.metadata();
    if (ACCEPTED_FORMATS.has(format)) return image;
  } catch {
    // Not an image sharp can read: refused below.
  }
  throw new UnsupportedPhotoError();
}
