import { z } from 'zod';

/** Dates travel as ISO strings in the JSON schema and are parsed into Date objects. */
export const isoDate = z
  .string()
  .describe('ISO 8601 date, e.g. 2026-02-10')
  .pipe(z.coerce.date({ errorMap: () => ({ message: 'Expected an ISO 8601 date' }) }));

export const orderId = z.string().regex(/^A-\d+$/, 'Order ids look like "A-1042"');
