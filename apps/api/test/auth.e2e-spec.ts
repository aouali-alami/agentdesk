import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp } from './helpers';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  const email = `e2e-${Date.now()}@agentdesk.dev`;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.get(PrismaService).user.deleteMany({ where: { email } });
    await app.close();
  });

  it('registers, logs in and reads the current user', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/api/auth/register')
      .send({ email, password: 'password123', name: 'E2E' })
      .expect(201);

    const login = await request(server)
      .post('/api/auth/login')
      .send({ email, password: 'password123' })
      .expect(200);

    const me = await request(server)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);

    expect(me.body).toMatchObject({ email, name: 'E2E', role: 'USER' });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('rejects requests without a token', () => {
    return request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('validates the request body', () => {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'x' })
      .expect(400);
  });
});
