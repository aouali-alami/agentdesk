import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, loginAsDemo } from './helpers';

describe('Demo domain (e2e)', () => {
  let app: INestApplication;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    token = await loginAsDemo(app);
  });

  afterAll(() => app.close());

  it('filters orders by status', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/orders')
      .query({ status: 'UNPAID', limit: 5 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.length).toBeLessThanOrEqual(5);
    expect(res.body.every((order: { status: string }) => order.status === 'UNPAID')).toBe(true);
  });

  it('returns 404 for an unknown order', () => {
    return request(app.getHttpServer())
      .get('/api/orders/A-0000')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('creates and updates a ticket', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ subject: 'e2e ticket', orderId: 'A-1000', priority: 'HIGH' })
      .expect(201);

    const updated = await request(server)
      .patch(`/api/tickets/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'RESOLVED' })
      .expect(200);

    expect(updated.body).toMatchObject({ status: 'RESOLVED', priority: 'HIGH' });
  });
});
