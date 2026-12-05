import { BaseSpirit } from '../../domain/base-spirits/base-spirit.ts';
import { LocalizedText, type PlainLocalizedText } from '../../domain/shared/localized-text.ts';
import { Position } from '../../domain/shared/position.ts';
import { restoring } from './restoring.ts';

/**
 * How a Base spirit is kept in the `baseSpirits` collection (#58): one document per Base spirit. As with every
 * document, its shape is a storage decision and the Base spirit's is a domain one.
 */
export interface BaseSpiritDocument {
  /** The Base spirit's own id: the domain makes it ('vodka' for the seven the bar started from), so MongoDB doesn't need to. */
  readonly _id: string;
  readonly name: PlainLocalizedText;
  readonly position: number;
}

export function toBaseSpiritDocument(spirit: BaseSpirit): BaseSpiritDocument {
  return { _id: spirit.id, name: spirit.name.toPlain(), position: spirit.position.value };
}

/** The way back goes through the domain's own factories (see `restoring`). */
export function toBaseSpirit(document: BaseSpiritDocument): BaseSpirit {
  return restoring('baseSpirits', document._id, () =>
    BaseSpirit.restore({
      id: document._id,
      details: { name: LocalizedText.of(document.name), position: Position.of(document.position) },
    }),
  );
}
