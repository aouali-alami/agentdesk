import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { Env } from '../config/env';
import { ConversationsModule } from '../conversations/conversations.module';
import { RunsModule } from '../runs/runs.module';
import { ToolsModule } from '../tools/tools.module';
import { AgentLoop } from './agent-loop';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { AGENT_OPTIONS, AgentOptions } from './agent.types';
import { LLM_PROVIDER } from './providers/llm.types';
import { createLlmProvider } from './providers/provider.factory';

@Module({
  imports: [
    ToolsModule,
    ConversationsModule,
    RunsModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        { ttl: 60_000, limit: config.get('RATE_LIMIT_PER_MINUTE', { infer: true }) },
      ],
    }),
  ],
  controllers: [AgentController],
  providers: [
    AgentLoop,
    AgentService,
    { provide: LLM_PROVIDER, inject: [ConfigService], useFactory: createLlmProvider },
    {
      provide: AGENT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): AgentOptions => ({
        maxSteps: config.get('AGENT_MAX_STEPS', { infer: true }),
      }),
    },
  ],
})
export class AgentModule {}
