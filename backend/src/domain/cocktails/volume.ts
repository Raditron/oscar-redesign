import { DomainError } from '../shared/domain-error.ts';

/** A volume that isn't a whole number of millilitres above 0. */
export class InvalidVolumeError extends DomainError {
  override readonly name = 'InvalidVolumeError';

  constructor(millilitres: number) {
    super(`A cocktail's volume is a whole number of millilitres above 0, e.g. 280, not ${millilitres}.`);
  }
}

/** How much a Cocktail holds, as the menu card shows it: "280 ml". Counted in whole millilitres. */
export class Volume {
  private readonly _millilitres: number;

  // Private: `ofMillilitres` is the one way in, so no Volume skips the check.
  private constructor(millilitres: number) {
    this._millilitres = millilitres;
  }

  /** Refuses with InvalidVolumeError a value that isn't a whole number above 0. */
  static ofMillilitres(millilitres: number): Volume {
    // A safe integer is a whole number that a double holds exactly; that also rules out NaN and Infinity.
    if (!Number.isSafeInteger(millilitres) || millilitres <= 0) throw new InvalidVolumeError(millilitres);
    return new Volume(millilitres);
  }

  get millilitres(): number {
    return this._millilitres;
  }
}
