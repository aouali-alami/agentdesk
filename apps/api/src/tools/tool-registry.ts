import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { toJsonSchema } from './json-schema';
import { AnyToolDefinition, ToolContext, ToolOutcome, ToolSpec } from './tool.types';

export const TOOL_DEFINITIONS = Symbol('TOOL_DEFINITIONS');

export type ParsedArgs = { ok: true; args: unknown } | { ok: false; error: string };

@Injectable()
export class ToolRegistry {
  private readonly logger = new Logger(ToolRegistry.name);
  private readonly tools = new Map<string, AnyToolDefinition>();
  private readonly specs = new Map<string, ToolSpec>();

  constructor(@Inject(TOOL_DEFINITIONS) definitions: AnyToolDefinition[]) {
    for (const tool of definitions) {
      if (this.tools.has(tool.name)) throw new Error(`Duplicate tool name "${tool.name}"`);
      this.tools.set(tool.name, tool);
      // Schemas are static, so convert once up front instead of on every request.
      this.specs.set(tool.name, {
        name: tool.name,
        description: tool.description,
        parameters: toJsonSchema(tool.schema),
      });
    }
  }

  /** Tools the given user is allowed to run. */
  availableFor(user: AuthUser): AnyToolDefinition[] {
    return [...this.tools.values()].filter((tool) => !tool.roles || tool.roles.includes(user.role));
  }

  specsFor(user: AuthUser): ToolSpec[] {
    return this.availableFor(user).map((tool) => this.specs.get(tool.name)!);
  }

  /** Returns the tool only if it exists and the user may run it. */
  find(name: string, user: AuthUser): AnyToolDefinition | undefined {
    const tool = this.tools.get(name);
    return tool && (!tool.roles || tool.roles.includes(user.role)) ? tool : undefined;
  }

  /** Validates model-provided arguments. Errors are phrased so the model can fix its call. */
  parseArgs(tool: AnyToolDefinition, raw: unknown): ParsedArgs {
    const result = tool.schema.safeParse(raw ?? {});
    if (result.success) return { ok: true, args: result.data };
    const error = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'arguments'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Invalid arguments for ${tool.name} — ${error}` };
  }

  /** Runs a tool with already-validated args. Never throws: failures are returned to the model. */
  async execute(tool: AnyToolDefinition, args: unknown, ctx: ToolContext): Promise<ToolOutcome> {
    const startedAt = Date.now();
    try {
      const data = await tool.handler(args, ctx);
      return { ok: true, data, latencyMs: Date.now() - startedAt };
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      if (error instanceof HttpException) {
        return { ok: false, error: error.message, latencyMs };
      }
      // Unexpected failures are logged in full but only a generic message reaches the model.
      this.logger.error(`Tool ${tool.name} failed`, error instanceof Error ? error.stack : error);
      return { ok: false, error: `${tool.name} failed unexpectedly`, latencyMs };
    }
  }
}
