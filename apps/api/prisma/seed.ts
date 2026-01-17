/**
 * Seeds a fictional shop so the agent has something realistic to work with.
 * Data is generated from a fixed seed (stable across runs) and dated relative
 * to "now" so questions like "unpaid orders from last week" always have answers.
 *
 * Existing shop data is kept unless the script runs with --reset.
 */
import { OrderStatus, PrismaClient, Role, TicketPriority, TicketStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;
const CUSTOMER_COUNT = 32;
const ORDER_COUNT = 160;
const HISTORY_DAYS = 60;

// mulberry32 — tiny deterministic PRNG
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const random = createRandom(42);

const FIRST_NAMES = [
  'Emma',
  'Lucas',
  'Sofia',
  'Noah',
  'Lina',
  'Adam',
  'Chloé',
  'Yassine',
  'Mia',
  'Hugo',
  'Nora',
  'Elias',
  'Inès',
  'Leo',
  'Sara',
  'Omar',
];
const LAST_NAMES = [
  'Martin',
  'Bernard',
  'El Idrissi',
  'Dubois',
  'Rossi',
  'Moreau',
  'Benali',
  'Laurent',
  'Garcia',
  'Fischer',
  'Petit',
  'Haddad',
];
const COUNTRIES = ['FR', 'DE', 'ES', 'IT', 'MA', 'BE', 'NL'];

const CATALOG = [
  { sku: 'KB-001', name: 'Mechanical Keyboard', priceCents: 12900 },
  { sku: 'MS-002', name: 'Wireless Mouse', priceCents: 4900 },
  { sku: 'MN-003', name: '27" 4K Monitor', priceCents: 42900 },
  { sku: 'HD-004', name: 'Noise-Cancelling Headphones', priceCents: 27900 },
  { sku: 'DK-005', name: 'Standing Desk', priceCents: 64900 },
  { sku: 'CH-006', name: 'Ergonomic Chair', priceCents: 51900 },
  { sku: 'WC-007', name: '1080p Webcam', priceCents: 8900 },
  { sku: 'DS-008', name: 'USB-C Docking Station', priceCents: 19900 },
  { sku: 'LT-009', name: 'Desk Lamp', priceCents: 3900 },
  { sku: 'LP-010', name: 'Laptop Stand', priceCents: 5900 },
] as const;

function statusForAge(ageDays: number): OrderStatus {
  const roll = random.next();
  if (roll < 0.05) return OrderStatus.CANCELLED;
  if (roll < 0.1) return OrderStatus.REFUNDED;
  if (ageDays < 3) return roll < 0.45 ? OrderStatus.UNPAID : OrderStatus.PAID;
  if (ageDays < 10) {
    if (roll < 0.3) return OrderStatus.UNPAID;
    return roll < 0.6 ? OrderStatus.PAID : OrderStatus.SHIPPED;
  }
  if (ageDays < 20) return roll < 0.2 ? OrderStatus.UNPAID : OrderStatus.SHIPPED;
  return OrderStatus.DELIVERED;
}

async function seedUsers() {
  const users = [
    { email: 'demo@agentdesk.dev', name: 'Demo User', password: 'demo1234', role: Role.USER },
    { email: 'admin@agentdesk.dev', name: 'Admin', password: 'admin1234', role: Role.ADMIN },
  ];

  const created = [];
  for (const { password, ...user } of users) {
    const passwordHash = await bcrypt.hash(password, 10);
    created.push(
      await prisma.user.upsert({
        where: { email: user.email },
        update: { passwordHash, role: user.role },
        create: { ...user, passwordHash },
      }),
    );
  }
  return created;
}

async function seedShop(ticketOwnerId: string) {
  await prisma.ticket.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();

  const customers = [];
  for (let i = 0; i < CUSTOMER_COUNT; i++) {
    const first = random.pick(FIRST_NAMES);
    const last = random.pick(LAST_NAMES);
    const slug = `${first}.${last}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z.]/g, '');
    customers.push(
      await prisma.customer.create({
        data: {
          name: `${first} ${last}`,
          email: `${slug}${i}@example.com`,
          country: random.pick(COUNTRIES),
          createdAt: new Date(Date.now() - random.int(HISTORY_DAYS, 400) * DAY_MS),
        },
      }),
    );
  }

  const now = Date.now();
  for (let i = 0; i < ORDER_COUNT; i++) {
    const ageDays = random.next() * HISTORY_DAYS;
    const items = Array.from({ length: random.int(1, 4) }, () => {
      const product = random.pick(CATALOG);
      return {
        sku: product.sku,
        name: product.name,
        quantity: random.int(1, 3),
        unitPriceCents: product.priceCents,
      };
    });

    await prisma.order.create({
      data: {
        id: `A-${1000 + i}`,
        customerId: random.pick(customers).id,
        status: statusForAge(ageDays),
        placedAt: new Date(now - ageDays * DAY_MS),
        totalCents: items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0),
        items: { create: items },
      },
    });
  }

  await prisma.ticket.createMany({
    data: [
      {
        orderId: 'A-1003',
        subject: 'Package arrived damaged',
        status: TicketStatus.IN_PROGRESS,
        priority: TicketPriority.HIGH,
        createdById: ticketOwnerId,
      },
      {
        orderId: 'A-1017',
        subject: 'Customer asks for invoice copy',
        status: TicketStatus.RESOLVED,
        priority: TicketPriority.LOW,
        createdById: ticketOwnerId,
      },
    ],
  });
}

async function main() {
  const [demo] = await seedUsers();

  const reset = process.argv.includes('--reset');
  if (!reset && (await prisma.order.count()) > 0) {
    console.log('Shop data already present, skipping (run with --reset to regenerate).');
    return;
  }

  await seedShop(demo.id);
  const orders = await prisma.order.count();
  console.log(`Seeded ${CUSTOMER_COUNT} customers and ${orders} orders.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
