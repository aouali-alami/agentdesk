import { z } from 'zod';
import { isoDate } from './definitions/schemas';
import { toJsonSchema } from './json-schema';

describe('toJsonSchema', () => {
  it('produces a plain object schema with descriptions and required fields', () => {
    const schema = toJsonSchema(
      z.object({
        email: z.string().email().describe('Customer email'),
        limit: z.number().int().optional(),
      }),
    );

    expect(schema).toMatchObject({
      type: 'object',
      properties: {
        email: { type: 'string', format: 'email', description: 'Customer email' },
        limit: { type: 'integer' },
      },
      required: ['email'],
    });
    expect(schema).not.toHaveProperty('$schema');
  });

  it('describes piped dates by their string input', () => {
    const schema = toJsonSchema(z.object({ from: isoDate }));
    expect(schema.properties).toEqual({
      from: { type: 'string', description: 'ISO 8601 date, e.g. 2026-02-10' },
    });
  });
});
