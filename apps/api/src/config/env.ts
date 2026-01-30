import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    JWT_SECRET: z.string().min(8, 'JWT_SECRET must be at least 8 characters'),
    JWT_EXPIRES_IN: z.string().default('1d'),

    LLM_PROVIDER: z.enum(['openai', 'gemini']).default('openai'),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default('gpt-4o-mini'),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
    AGENT_MAX_STEPS: z.coerce.number().int().min(1).max(20).default(6),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
  })
  .superRefine((env, ctx) => {
    const keyName = env.LLM_PROVIDER === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY';
    if (!env[keyName]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [keyName],
        message: `required when LLM_PROVIDER is "${env.LLM_PROVIDER}"`,
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Used by ConfigModule to fail fast on boot when the environment is misconfigured,
 * instead of crashing later on the first request that needs a missing value.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
