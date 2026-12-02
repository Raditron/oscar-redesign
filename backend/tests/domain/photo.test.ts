// Seam: the domain layer, without HTTP or a database. A Photo (a Cocktail's photo, a Special night's Banner) is one
// file kept by the backend, its size in pixels, and what it shows in both languages. Its file name is the file's key
// in the database and ends up in the photo's address, so it can only be one plain name.
import { describe, expect, it } from 'vitest';
import { InvalidPhotoFileError, InvalidPhotoSizeError, isPhotoFileName, Photo, type PhotoDetails } from '../../src/domain/shared/photo.ts';
import { LocalizedText } from '../../src/domain/shared/localized-text.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

const ALT = LocalizedText.of({ bg: 'Tarator: водка, Скинос, лимон, битер', en: 'Tarator: vodka, Skinos, lemon, bitters' });

const photo = (changes: Partial<PhotoDetails> = {}): PhotoDetails => ({
  file: '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp',
  width: 1120,
  height: 1132,
  alt: ALT,
  ...changes,
});

describe('Photo', () => {
  it('keeps its file, its size and its alt text', () => {
    const kept = Photo.of(photo());

    expect([kept.file, kept.width, kept.height, kept.alt.en]).toEqual([
      '3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp',
      1120,
      1132,
      'Tarator: vodka, Skinos, lemon, bitters',
    ]);
  });

  it.each([
    ['a folder in it', 'cocktails/tarator.webp'],
    ['a Windows folder in it', 'cocktails\\tarator.webp'],
    ['a way out of the folder', '../config.webp'],
    ['a leading dot', '.hidden.webp'],
    ['no extension', 'tarator'],
    ['a space in it', 'tara tor.webp'],
    ['an address', 'https://example.com/tarator.webp'],
    ['nothing', ''],
  ])('refuses a file name with %s, and isPhotoFileName says no to it', (_case, file) => {
    expectRefusal(() => Photo.of(photo({ file })), InvalidPhotoFileError);
    expect(isPhotoFileName(file)).toBe(false);
  });

  it('says yes, with isPhotoFileName, to a name a Photo takes', () => {
    expect(isPhotoFileName('3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp')).toBe(true);
  });

  it.each([
    ['no width', { width: 0 }],
    ['a negative height', { height: -1 }],
    ['part of a pixel', { width: 1120.5 }],
    ['no number at all', { height: Number.NaN }],
  ])('refuses a size with %s', (_case, size) => {
    expectRefusal(() => Photo.of(photo(size)), InvalidPhotoSizeError);
  });

  it('is described with other words as a new Photo of the same file, leaving itself as it was', () => {
    const before = Photo.of(photo());
    const alt = LocalizedText.of({ bg: 'Зелен коктейл', en: 'A green cocktail' });

    const after = before.withAlt(alt);

    expect([after.file, after.width, after.height, after.alt.en]).toEqual([before.file, 1120, 1132, 'A green cocktail']);
    expect(before.alt.en).toBe('Tarator: vodka, Skinos, lemon, bitters');
  });

  it('is kept in another file as a new Photo of the same size and words, leaving itself as it was', () => {
    const before = Photo.of(photo());

    const after = before.inFile('copy-of-tarator.webp');

    expect([after.file, after.width, after.height, after.alt.en]).toEqual([
      'copy-of-tarator.webp',
      1120,
      1132,
      'Tarator: vodka, Skinos, lemon, bitters',
    ]);
    expect(before.file).toBe('3f2a9c1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.webp');
  });

  it('refuses to be kept in a file whose name is not one plain name', () => {
    expectRefusal(() => Photo.of(photo()).inFile('../config.webp'), InvalidPhotoFileError);
  });
});
