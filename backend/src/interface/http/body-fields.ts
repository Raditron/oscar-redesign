// The pieces request bodies are built from, shared by every resource's schema: a required text, a text the domain
// parses, a LocalizedText, a number the domain checks, a list that holds each id once. Each takes the message the admin
// panel shows next to the field when it is missing or is not the kind of value it wants. What the domain refuses (a
// phone without its country code, a slug with capitals) is the domain's own message, put on the same field.
import { z } from 'zod';
import { SectionSlug } from '../../domain/sections/section-slug.ts';
import { DomainError } from '../../domain/shared/domain-error.ts';
import { LocalizedText } from '../../domain/shared/localized-text.ts';
import { Money } from '../../domain/shared/money.ts';
import { Position } from '../../domain/shared/position.ts';
import { RepeatedIdError } from '../../domain/shared/repeated-id-error.ts';
import { Slug } from '../../domain/shared/slug.ts';

/**
 * A zod transform that builds a domain value, and when the domain refuses it, reports the refusal as a problem with
 * that field, with the domain's message. So the rule is written once, in the domain: the schema doesn't copy it, it
 * asks. Anything but a DomainError is a bug, and goes on as it is.
 */
export function viaDomain<Input, Output>(make: (input: Input) => Output) {
  return (input: Input, context: z.core.$RefinementCtx<Input>): Output => {
    try {
      return make(input);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      context.issues.push({ code: 'custom', message: error.message, input });
      return z.NEVER;
    }
  };
}

/**
 * A refinement of a list kept by its ids (MenuItems, a night's Own groups): asks the domain's own rule `refuse` whether
 * an id is listed twice, and puts its refusal (a RepeatedIdError) on the id of the second listing (`items.3.id`), where
 * the admin panel shows it. Like every refinement, it runs once each one in the list is readable.
 */
export function eachIdOnce(refuse: (ids: readonly (string | null)[]) => void) {
  return <Listed extends { readonly id: string | null }>(
    list: readonly Listed[],
    context: z.core.$RefinementCtx<readonly Listed[]>,
  ): void => {
    try {
      refuse(list.map((one) => one.id));
    } catch (error) {
      if (!(error instanceof RepeatedIdError)) throw error;
      context.addIssue({ code: 'custom', message: error.message, input: list, path: [error.index, 'id'] });
    }
  };
}

/** A required text with no blank at either end, and not empty. */
export const nonBlank = (message: string) => z.string({ error: message }).trim().min(1, { error: message });

/** A required text the domain parses into a value object (an email, a link, a time of day, …). */
export const parsedText = <Value>(message: string, parse: (text: string) => Value) =>
  z.string({ error: message }).trim().transform(viaDomain(parse));

/** `{ bg, en }`, both required and neither blank, named `noun` in the messages ("Enter the English name."). */
export const localizedText = (noun: string) =>
  z
    .object(
      { bg: nonBlank(`Enter the Bulgarian ${noun}.`), en: nonBlank(`Enter the English ${noun}.`) },
      { error: `Enter the ${noun} in Bulgarian and in English.` },
    )
    .transform((texts) => LocalizedText.of(texts));

/** Whole euro cents, never negative: 1500 for 15 €. */
export const money = (message: string) => z.number({ error: message }).transform(viaDomain(Money.ofCents));

/** What the admin panel shows next to a slug that is missing or isn't text. */
const SLUG_MESSAGE = 'Enter the slug: lower-case letters and digits, with single hyphens between them.';

/** A Slug of a Category or a Cocktail. */
export const slug = parsedText(SLUG_MESSAGE, Slug.parse);

/** A Section's slug: a Slug the menu page doesn't use for a part of its own (SectionSlug). */
export const sectionSlug = parsedText(SLUG_MESSAGE, SectionSlug.parse);

/** A Position, from 1. */
export const position = z.number({ error: 'Enter the position as a whole number from 1.' }).transform(viaDomain(Position.of));
