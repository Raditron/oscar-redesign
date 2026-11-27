// Images for the photo tests, made in memory with sharp: no image files in the repo, and each test says exactly what
// it uploads. Each is a dark glass on black, like the bar's photos, with some detail so the encoders have work to do.
import sharp from 'sharp';

export interface TestImageOptions {
  readonly width: number;
  readonly height: number;
  readonly format: 'jpeg' | 'png' | 'webp' | 'gif' | 'tiff';
  /** EXIF data a phone writes: here, where it was taken (GPS) and the camera. JPEG only. */
  readonly withPhoneExif?: boolean;
  /**
   * The EXIF orientation a phone writes when it was held upright: 6 means "turn a quarter clockwise to show". The
   * pixels are stored as the sensor saw them, `width` × `height`. JPEG only.
   */
  readonly orientation?: number;
}

/** An image of the given size and format, as an Admin's computer or phone would upload it. */
export async function testImage({ width, height, format, withPhoneExif = false, orientation }: TestImageOptions): Promise<Buffer> {
  const glass = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<rect width="100%" height="100%" fill="#000"/>` +
      `<ellipse cx="50%" cy="55%" rx="22%" ry="30%" fill="#b19859"/>` +
      `</svg>`,
  );
  const image = sharp(glass);
  if (orientation !== undefined) return image.jpeg().withMetadata({ orientation }).toBuffer();
  if (withPhoneExif) {
    return image
      .jpeg()
      .withExif({ IFD0: { Make: 'TestPhone', Model: 'TestPhone 1' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '42/1 41/1 0/1' } })
      .toBuffer();
  }
  return image.toFormat(format).toBuffer();
}

/** A JPEG as a phone takes it: 3000 × 2000, with EXIF data saying where it was taken. */
export const phonePhoto = (): Promise<Buffer> => testImage({ width: 3000, height: 2000, format: 'jpeg', withPhoneExif: true });

/** What the backend serves a photo as, read back: its format, size, and whether it carries EXIF or ICC data. */
export async function describeImage(bytes: Buffer) {
  const { format, width, height, exif, icc } = await sharp(bytes).metadata();
  return { format, width, height, hasExif: exif !== undefined, hasIcc: icc !== undefined };
}
