import { Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CustomersService } from '../customers/customers.service';
import { OrdersService } from '../orders/orders.service';
import { StatsService } from '../stats/stats.service';
import { TicketsService } from '../tickets/tickets.service';
import { ToolContext } from './tool.types';

@Injectable()
export class ToolContextFactory {
  constructor(
    private readonly orders: OrdersService,
    private readonly customers: CustomersService,
    private readonly tickets: TicketsService,
    private readonly stats: StatsService,
  ) {}

  create(user: AuthUser): ToolContext {
    return {
      user,
      orders: this.orders,
      customers: this.customers,
      tickets: this.tickets,
      stats: this.stats,
    };
  }
}
