import { Injectable, Logger } from '@nestjs/common';
import { Prisma, RunStatus, ToolCallStatus } from '@prisma/client';
import { AgentEvent, RunStatus as AgentRunStatus } from '../agent/agent.types';
import { TokenUsage } from '../agent/providers/llm.types';
import { PrismaService } from '../prisma/prisma.service';
import { estimateCost } from './pricing';

export interface RunMetadata {
  userId: string;
  conversationId: string;
  trigger: 'chat' | 'confirm';
  input: string;
  provider: string;
  model: string;
}

const STATUS_BY_OUTCOME: Record<AgentRunStatus, RunStatus> = {
  completed: RunStatus.COMPLETED,
  awaiting_confirmation: RunStatus.AWAITING_CONFIRMATION,
  max_steps: RunStatus.MAX_STEPS,
};

const INPUT_PREVIEW_LENGTH = 500;

@Injectable()
export class RunsService {
  private readonly logger = new Logger(RunsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Passes agent events through untouched while recording the run: status, latency,
   * token usage, cost and every tool invocation. Logging failures never break the stream.
   */
  async *track(meta: RunMetadata, events: AsyncIterable<AgentEvent>): AsyncGenerator<AgentEvent> {
    const run = await this.prisma.agentRun.create({
      data: { ...meta, input: meta.input.slice(0, INPUT_PREVIEW_LENGTH) },
    });
    const startedAt = Date.now();
    let status: RunStatus = RunStatus.ABORTED;
    let usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };
    let error: string | undefined;

    try {
      for await (const event of events) {
        if (event.type === 'tool_result') {
          await this.safely(() =>
            this.prisma.toolInvocation.create({
              data: {
                runId: run.id,
                toolCallId: event.id,
                name: event.name,
                status: event.status as ToolCallStatus,
                latencyMs: event.latencyMs,
              },
            }),
          );
        } else if (event.type === 'done') {
          status = STATUS_BY_OUTCOME[event.status];
          usage = event.usage;
        }
        yield event;
      }
    } catch (err) {
      status = RunStatus.FAILED;
      error = err instanceof Error ? err.message : String(err);
      throw err;
    } finally {
      await this.finish(run.id, meta.model, { status, usage, error, startedAt });
    }
  }

  list(limit = 50) {
    return this.prisma.agentRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      include: {
        user: { select: { email: true } },
        toolCalls: { select: { name: true, status: true, latencyMs: true } },
      },
    });
  }

  async stats(since: Date) {
    const where: Prisma.AgentRunWhereInput = { createdAt: { gte: since } };
    const [totals, byStatus, byTool] = await Promise.all([
      this.prisma.agentRun.aggregate({
        where,
        _count: { _all: true },
        _sum: { inputTokens: true, outputTokens: true, costUsd: true },
        _avg: { latencyMs: true },
      }),
      this.prisma.agentRun.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.toolInvocation.groupBy({
        by: ['name'],
        where: { run: where },
        _count: { _all: true },
        _avg: { latencyMs: true },
        orderBy: { _count: { name: 'desc' } },
      }),
    ]);

    return {
      since,
      runs: totals._count._all,
      inputTokens: totals._sum.inputTokens ?? 0,
      outputTokens: totals._sum.outputTokens ?? 0,
      costUsd: totals._sum.costUsd ?? 0,
      avgLatencyMs: Math.round(totals._avg.latencyMs ?? 0),
      byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
      tools: byTool.map((row) => ({
        name: row.name,
        calls: row._count._all,
        avgLatencyMs: Math.round(row._avg.latencyMs ?? 0),
      })),
    };
  }

  private async finish(
    runId: string,
    model: string,
    outcome: { status: RunStatus; usage: TokenUsage; error?: string; startedAt: number },
  ) {
    const latencyMs = Date.now() - outcome.startedAt;
    const costUsd = estimateCost(model, outcome.usage);
    await this.safely(() =>
      this.prisma.agentRun.update({
        where: { id: runId },
        data: {
          status: outcome.status,
          ...outcome.usage,
          costUsd,
          latencyMs,
          error: outcome.error,
          finishedAt: new Date(),
        },
      }),
    );
    this.logger.log(
      `run ${runId} ${outcome.status} in ${latencyMs}ms ` +
        `(${outcome.usage.inputTokens}+${outcome.usage.outputTokens} tokens, $${costUsd ?? '?'})`,
    );
  }

  private async safely(write: () => Promise<unknown>): Promise<void> {
    try {
      await write();
    } catch (error) {
      this.logger.warn(`Failed to record run data: ${(error as Error).message}`);
    }
  }
}
