import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface OrderSearch {
  status?: OrderStatus;
  from?: Date;
  to?: Date;
  customerEmail?: string;
  minTotalCents?: number;
  limit?: number;
}

const MAX_RESULTS = 50;
const REFUNDABLE: OrderStatus[] = [OrderStatus.PAID, OrderStatus.SHIPPED, OrderStatus.DELIVERED];

const withCustomer = {
  customer: { select: { id: true, name: true, email: true } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  search(query: OrderSearch) {
    const where: Prisma.OrderWhereInput = {
      status: query.status,
      totalCents: query.minTotalCents ? { gte: query.minTotalCents } : undefined,
      placedAt: query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
      customer: query.customerEmail
        ? { email: { equals: query.customerEmail, mode: 'insensitive' } }
        : undefined,
    };

    return this.prisma.order.findMany({
      where,
      include: withCustomer,
      orderBy: { placedAt: 'desc' },
      take: Math.min(query.limit ?? 20, MAX_RESULTS),
    });
  }

  async findOne(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        ...withCustomer,
        items: true,
        tickets: { select: { id: true, subject: true, status: true, priority: true } },
      },
    });
    if (!order) throw new NotFoundException(`Order ${id} not found`);
    return order;
  }

  async refund(id: string) {
    const order = await this.findOne(id);
    if (!REFUNDABLE.includes(order.status)) {
      throw new BadRequestException(`Order ${id} is ${order.status} and cannot be refunded`);
    }
    return this.prisma.order.update({
      where: { id },
      data: { status: OrderStatus.REFUNDED },
      include: withCustomer,
    });
  }
}
