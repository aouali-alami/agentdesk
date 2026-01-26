import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { OrdersModule } from '../orders/orders.module';
import { StatsModule } from '../stats/stats.module';
import { TicketsModule } from '../tickets/tickets.module';
import { ALL_TOOLS } from './definitions';
import { ToolContextFactory } from './tool-context.factory';
import { TOOL_DEFINITIONS, ToolRegistry } from './tool-registry';
import { ToolsController } from './tools.controller';

@Module({
  imports: [OrdersModule, CustomersModule, TicketsModule, StatsModule],
  controllers: [ToolsController],
  providers: [{ provide: TOOL_DEFINITIONS, useValue: ALL_TOOLS }, ToolRegistry, ToolContextFactory],
  exports: [ToolRegistry, ToolContextFactory],
})
export class ToolsModule {}
