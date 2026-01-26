import { z } from 'zod';
import { Options, zodToJsonSchema } from 'zod-to-json-schema';
import { JsonSchema } from './tool.types';

const OPTIONS: Partial<Options<'openApi3'>> = {
  target: 'openApi3',
  $refStrategy: 'none',
  pipeStrategy: 'input',
};

/**
 * Converts a tool's Zod schema into the JSON schema the model sees.
 * Inlines everything ($refStrategy none) because providers don't resolve refs,
 * and describes pipes by their input so "ISO date string" stays a string.
 */
export function toJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  const { $schema: _ignored, ...jsonSchema } = zodToJsonSchema(schema, OPTIONS) as JsonSchema;
  return jsonSchema;
}
