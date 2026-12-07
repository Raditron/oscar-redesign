// A Category and its Section (#60): the bar's rules about the two aggregates at once. A Category names its Section by
// id and the list is the Admin's, so neither aggregate can answer them alone: they are plain functions, given what each
// needs of the other, which the application services load and hand in. As cocktail-base-rules.ts does for a Cocktail
// and its Base spirit.
import { DomainError } from '../shared/domain-error.ts';
import type { LocalizedText } from '../shared/localized-text.ts';
import type { SectionId } from './section.ts';

/** A Category in a Section the list doesn't have: never there, or deleted meanwhile. */
export class UnknownSectionError extends DomainError {
  override readonly name = 'UnknownSectionError';

  constructor(section: SectionId) {
    super(`There is no section ${section}. It may have been deleted meanwhile: pick one on the list.`);
  }
}

/** A Section that holds a Category, asked to be deleted: the Category would be left out of the menu. */
export class SectionInUseError extends DomainError {
  override readonly name = 'SectionInUseError';

  constructor(categories: readonly LocalizedText[]) {
    const names = categories.map((name) => name.en).join(', ');
    super(`This section holds ${names}: move each to another section, or delete it, before deleting the section.`);
  }
}

/**
 * Refuses, with UnknownSectionError, a Category in a Section the list doesn't have. Asked as a Category is added or
 * changed, never as one is read: a Category saved into a Section at the moment it was deleted still loads (the menu
 * then leaves it out: category-lists.ts).
 */
export function refuseUnknownSection({ section, sections }: {
  readonly section: SectionId;
  readonly sections: readonly { readonly id: SectionId }[];
}): void {
  if (!sections.some((one) => one.id === section)) throw new UnknownSectionError(section);
}

/**
 * Refuses, with SectionInUseError, to delete the Section `id` while it holds any Category, whatever its items (hidden
 * ones too): every Category is handed in. The refusal names the ones it holds.
 */
export function refuseDeletingInUse({ id, categories }: {
  readonly id: SectionId;
  readonly categories: readonly { readonly section: SectionId; readonly name: LocalizedText }[];
}): void {
  const held = categories.filter((category) => category.section === id);
  if (held.length > 0) throw new SectionInUseError(held.map((category) => category.name));
}
