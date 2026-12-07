import { DomainError } from '../shared/domain-error.ts';
import { LocalizedText, type PlainLocalizedText } from '../shared/localized-text.ts';

/** The most characters a Section's description holds, in each language. */
const MOST_DESCRIPTION_CHARACTERS = 300;

/** A description longer than MOST_DESCRIPTION_CHARACTERS in one of its languages. */
export class DescriptionTooLongError extends DomainError {
  override readonly name = 'DescriptionTooLongError';

  constructor({ language, length }: { readonly language: 'Bulgarian' | 'English'; readonly length: number }) {
    super(
      `A section's description is at most ${MOST_DESCRIPTION_CHARACTERS} characters in each language; the ${language} one has ${length}.`,
    );
  }
}

/**
 * The line under a Section's heading on the menu page: plain text in both languages, at most 300 characters in each.
 *
 * Checked once, as it is made, so a Section that holds one doesn't check it again. It is a LocalizedText, so whatever
 * writes one down (the API's JSON, a document) writes it down too.
 */
export class SectionDescription extends LocalizedText {
  // Type only, never set: a plain LocalizedText lacks it, so one that may be longer can't be passed as a description.
  private declare readonly short: true;

  private constructor(bg: string, en: string) {
    super(bg, en);
  }

  /**
   * Refuses what LocalizedText.of refuses (BlankTextError), and with DescriptionTooLongError more than 300 characters in
   * either language, counted once the spaces at either end are taken off.
   */
  static override of(texts: PlainLocalizedText): SectionDescription {
    const { bg, en } = LocalizedText.of(texts);
    // .length counts as a browser's maxlength does, so the admin panel's limit and this one agree
    if (bg.length > MOST_DESCRIPTION_CHARACTERS) throw new DescriptionTooLongError({ language: 'Bulgarian', length: bg.length });
    if (en.length > MOST_DESCRIPTION_CHARACTERS) throw new DescriptionTooLongError({ language: 'English', length: en.length });
    return new SectionDescription(bg, en);
  }
}
