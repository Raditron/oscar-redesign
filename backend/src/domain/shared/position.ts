import { DomainError } from './domain-error.ts';

/** A number that can't be a Position: below 1, or not a whole number. */
export class InvalidPositionError extends DomainError {
  override readonly name = 'InvalidPositionError';

  constructor(value: number) {
    super(`A position is a whole number from 1 up (1 comes first), not ${value}.`);
  }
}

/**
 * Where a Category stands among the Categories of its Section, a Cocktail among the Cocktails of its kind (the
 * signature ones, or the classic ones), a Base spirit among the Base spirits, or a Section among the Sections (#60): the
 * bar's chosen order, lowest first. Counted from 1, the way the bar's staff number things.
 */
export class Position {
  private readonly _value: number;

  // Private: `of` is the one way in, so no Position skips the check.
  private constructor(value: number) {
    this._value = value;
  }

  /** Refuses with InvalidPositionError a value below 1 or a fraction. */
  static of(value: number): Position {
    // A safe integer is a whole number that a double holds exactly; that also rules out NaN and Infinity.
    if (!Number.isSafeInteger(value) || value < 1) throw new InvalidPositionError(value);
    return new Position(value);
  }

  get value(): number {
    return this._value;
  }

  /** For sorting: negative when `a` comes first, positive when `b` does, 0 when they share a place. */
  static compare(a: Position, b: Position): number {
    return a._value - b._value;
  }
}
