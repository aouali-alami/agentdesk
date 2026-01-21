import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CustomerLookup {
  id?: string;
  email?: string;
}

const NON_REVENUE: OrderStatus[] = [
  OrderStatus.UNPAID,
  OrderStatus.CANCELLED,
  OrderStatus.REFUNDED,
];

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the customer together with a short history summary. */
  async find({ id, email }: CustomerLookup) {
    if (!id && !email) throw new BadRequestException('Provide either an id or an email');

    const customer = await this.prisma.customer.findFirst({
      where: id ? { id } : { email: { equals: email, mode: 'insensitive' } },
      include: {
        orders: {
          orderBy: { placedAt: 'desc' },
          take: 5,
          select: { id: true, status: true, totalCents: true, placedAt: true },
        },
      },
    });
    if (!customer) throw new NotFoundException(`Customer ${id ?? email} not found`);

    const [orderCount, spent] = await Promise.all([
      this.prisma.order.count({ where: { customerId: customer.id } }),
      this.prisma.order.aggregate({
        where: { customerId: customer.id, status: { notIn: NON_REVENUE } },
        _sum: { totalCents: true },
      }),
    ]);

    const { orders: recentOrders, ...profile } = customer;
    return {
      ...profile,
      orderCount,
      lifetimeValueCents: spent._sum.totalCents ?? 0,
      recentOrders,
    };
  }
}
