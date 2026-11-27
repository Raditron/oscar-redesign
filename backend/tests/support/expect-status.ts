import type { Response } from 'supertest';
import { expect } from 'vitest';

/**
 * Expects `response` to have `status`, and when it hasn't, says what the backend answered instead:
 * "expected 201, got 400 VALIDATION_FAILED: Some fields are missing or invalid. (price: Enter the price …)".
 * A bare `expect(response.status).toBe(201)` says only "expected 400 to be 201" and leaves you to find out why.
 *
 * Every contract test checks its statuses through it, so a failure names the code and the fields the backend gave.
 */
export function expectStatus(response: Response, status: number): void {
  expect(response.status, `expected ${status}, got ${answerOf(response)}`).toBe(status);
}

/** A response as one line: its status, and the code, message and field details of an error body. */
function answerOf(response: Response): string {
  const { code, message, details } = (response.body ?? {}) as {
    code?: string;
    message?: string;
    details?: readonly { field: string; message: string }[];
  };
  if (code === undefined) return String(response.status);
  const fields = details?.map((detail) => `${detail.field}: ${detail.message}`).join('; ');
  return `${response.status} ${code}: ${message ?? ''}${fields ? ` (${fields})` : ''}`;
}
