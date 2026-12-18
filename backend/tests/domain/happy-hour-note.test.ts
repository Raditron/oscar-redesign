// Seam: the domain layer, without HTTP or a database. The note under the happy hour is a LocalizedText of at most 200
// characters in each language.
import { describe, expect, it } from 'vitest';
import { HappyHourNote, HappyHourNoteTooLongError } from '../../src/domain/happy-hour/happy-hour-note.ts';
import { BlankTextError } from '../../src/domain/shared/localized-text.ts';
import { expectRefusal } from '../support/expect-refusal.ts';

describe('HappyHourNote', () => {
  it('keeps its two texts, trimmed', () => {
    const note = HappyHourNote.of({ bg: ' Само на бара ', en: ' At the bar only ' });

    expect(note.toPlain()).toEqual({ bg: 'Само на бара', en: 'At the bar only' });
  });

  it('allows 200 characters in each language', () => {
    expect(HappyHourNote.of({ bg: 'б'.repeat(200), en: 'e'.repeat(200) }).bg).toHaveLength(200);
  });

  it.each([
    ['Bulgarian', { bg: 'б'.repeat(201), en: 'ok' }],
    ['English', { bg: 'ok', en: 'e'.repeat(201) }],
  ])('refuses more than 200 characters in %s', (_language, texts) => {
    expectRefusal(() => HappyHourNote.of(texts), HappyHourNoteTooLongError);
  });

  it('refuses a note blank in one language', () => {
    expectRefusal(() => HappyHourNote.of({ bg: 'Само на бара', en: '  ' }), BlankTextError);
  });
});
