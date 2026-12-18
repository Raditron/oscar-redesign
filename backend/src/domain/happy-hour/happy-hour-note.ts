import { DomainError } from '../shared/domain-error.ts';
import { LocalizedText, type PlainLocalizedText } from '../shared/localized-text.ts';

/** The most characters a HappyHour's note holds, in each language. */
const MOST_NOTE_CHARACTERS = 200;

/** A note longer than MOST_NOTE_CHARACTERS in one of its languages. */
export class HappyHourNoteTooLongError extends DomainError {
  override readonly name = 'HappyHourNoteTooLongError';

  constructor({ language, length }: { readonly language: 'Bulgarian' | 'English'; readonly length: number }) {
    super(`A happy hour's note is at most ${MOST_NOTE_CHARACTERS} characters in each language; the ${language} one has ${length}.`);
  }
}

/**
 * The short line under the happy hour on the site ("only at the bar"): plain text in both languages, at most 200
 * characters in each. Checked once, as it is made, like a Section's description; a LocalizedText, so whatever writes one
 * down (the API's JSON, a document) writes it down too.
 */
export class HappyHourNote extends LocalizedText {
  // Type only, never set: a plain LocalizedText lacks it, so one that may be longer can't be passed as a note.
  private declare readonly short: true;

  private constructor(bg: string, en: string) {
    super(bg, en);
  }

  /**
   * Refuses what LocalizedText.of refuses (BlankTextError), and with HappyHourNoteTooLongError more than 200
   * characters in either language, counted once the spaces at either end are taken off.
   */
  static override of(texts: PlainLocalizedText): HappyHourNote {
    const { bg, en } = LocalizedText.of(texts);
    if (bg.length > MOST_NOTE_CHARACTERS) throw new HappyHourNoteTooLongError({ language: 'Bulgarian', length: bg.length });
    if (en.length > MOST_NOTE_CHARACTERS) throw new HappyHourNoteTooLongError({ language: 'English', length: en.length });
    return new HappyHourNote(bg, en);
  }
}
