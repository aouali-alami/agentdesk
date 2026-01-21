import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TicketPriority, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateTicketInput {
  subject: string;
  description?: string;
  orderId?: string;
  priority?: TicketPriority;
}

export interface UpdateTicketInput {
  status?: TicketStatus;
  priority?: TicketPriority;
}

export interface TicketFilter {
  status?: TicketStatus;
  orderId?: string;
}

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  list(filter: TicketFilter = {}) {
    return this.prisma.ticket.findMany({
      where: filter,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async create(input: CreateTicketInput, createdById: string) {
    if (input.orderId) {
      const exists = await this.prisma.order.count({ where: { id: input.orderId } });
      if (!exists) throw new NotFoundException(`Order ${input.orderId} not found`);
    }
    return this.prisma.ticket.create({ data: { ...input, createdById } });
  }

  async update(id: number, input: UpdateTicketInput) {
    try {
      return await this.prisma.ticket.update({ where: { id }, data: input });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException(`Ticket #${id} not found`);
      }
      throw error;
    }
  }
}
