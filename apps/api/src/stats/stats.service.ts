import { Injectable } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface StatsRange {
  from: Date;
  to: Date;
}

const REVENUE_STATUSES: OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.SHIPPED,
  OrderStatus.DELIVERED,
];

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary({ from, to }: StatsRange) {
    const byStatus = await this.prisma.order.groupBy({
      by: ['status'],
      where: { placedAt: { gte: from, lte: to } },
      _count: { _all: true },
      _sum: { totalCents: true },
    });

    const orderCount = byStatus.reduce((sum, row) => sum + row._count._all, 0);
    const revenueRows = byStatus.filter((row) => REVENUE_STATUSES.includes(row.status));
    const revenueCents = revenueRows.reduce((sum, row) => sum + (row._sum.totalCents ?? 0), 0);
    const paidCount = revenueRows.reduce((sum, row) => sum + row._count._all, 0);

    return {
      from,
      to,
      orderCount,
      revenueCents,
      averageOrderValueCents: paidCount ? Math.round(revenueCents / paidCount) : 0,
      byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
    };
  }
}
