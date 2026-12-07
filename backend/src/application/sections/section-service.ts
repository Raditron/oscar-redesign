import type { CategoryRepository } from '../../domain/categories/category-repository.ts';
import { refuseDeletingInUse } from '../../domain/sections/category-section-rules.ts';
import type { SectionRepository } from '../../domain/sections/section-repository.ts';
import { Section, type SectionDetails, type SectionId } from '../../domain/sections/section.ts';
import { refuseSlugHeldByAnother } from '../../domain/shared/duplicate-slug-error.ts';
import { inListOrder } from '../../domain/shared/list-order.ts';
import { SectionNotFoundError } from './section-errors.ts';

/** What the service is built from: where the Sections are kept, and the Categories that stand in them. */
export interface SectionServiceParts {
  readonly sections: SectionRepository;
  /** Every Category: a Section that holds one can't be deleted. */
  readonly categories: CategoryRepository;
}

/**
 * The use cases for Sections (#60), one method each. A service orchestrates: it loads and saves through the
 * SectionRepository and leaves every rule to the domain: a reserved slug and a long description never get this far (the
 * body is parsed into a SectionSlug and a SectionDescription), inListOrder orders them, "no two share a slug" is asked
 * of the repository here (refuseSlugHeldByAnother, as for Categories), and category-section-rules.ts refuses to delete
 * one that holds a Category, given the Categories it loads.
 */
export class SectionService {
  private readonly sections: SectionRepository;
  private readonly categories: CategoryRepository;

  constructor({ sections, categories }: SectionServiceParts) {
    this.sections = sections;
    this.categories = categories;
  }

  /** What the admin panel lists: every Section, in the bar's order. */
  async list(): Promise<Section[]> {
    return inListOrder(await this.sections.findAll());
  }

  /** Throws DuplicateSlugError when another Section has the slug. */
  async add(details: SectionDetails): Promise<Section> {
    const section = Section.create(details);
    await this.refuseSlugOfAnother(section);
    await this.sections.save(section);
    return section;
  }

  /**
   * A rename, a new description, another look, a move in the list, or all at once. Throws SectionNotFoundError when
   * there is no Section with that id, and DuplicateSlugError when another Section has the slug.
   */
  async edit({ id, details }: { readonly id: SectionId; readonly details: SectionDetails }): Promise<Section> {
    const section = await this.found(id);
    section.edit(details);
    await this.refuseSlugOfAnother(section);
    await this.sections.save(section);
    return section;
  }

  /**
   * Throws SectionNotFoundError when there is no Section with that id, and SectionInUseError while it holds any
   * Category. The check and the delete are two steps, with no lock, as for a Base spirit: why that is accepted is in
   * ARCHITECTURE.md, "Sections: the API".
   */
  async delete(id: SectionId): Promise<void> {
    await this.found(id);
    refuseDeletingInUse({ id, categories: await this.categories.findAll() });
    if (!(await this.sections.delete(id))) throw new SectionNotFoundError();
  }

  /** The Section with that id. Throws SectionNotFoundError when there is none. */
  private async found(id: SectionId): Promise<Section> {
    const section = await this.sections.findById(id);
    if (section === undefined) throw new SectionNotFoundError();
    return section;
  }

  /** Nothing is saved before this passes, so a refused Section leaves the stored one as it was. */
  private async refuseSlugOfAnother(section: Section): Promise<void> {
    refuseSlugHeldByAnother(await this.sections.findBySlug(section.slug), section.id);
  }
}
