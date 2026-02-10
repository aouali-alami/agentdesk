import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/setup-app';

export async function createTestApp(
  configure: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
): Promise<INestApplication> {
  const moduleRef = await configure(Test.createTestingModule({ imports: [AppModule] })).compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return app;
}

const SEEDED_ACCOUNTS = {
  demo: { email: 'demo@agentdesk.dev', password: 'demo1234' },
  admin: { email: 'admin@agentdesk.dev', password: 'admin1234' },
};

/** Logs in with a seeded account and returns a bearer token. */
export async function login(
  app: INestApplication,
  account: keyof typeof SEEDED_ACCOUNTS,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send(SEEDED_ACCOUNTS[account])
    .expect(200);
  return res.body.accessToken;
}

export const loginAsDemo = (app: INestApplication) => login(app, 'demo');

/** Parses a raw SSE body into the JSON payloads of its events. */
export function parseSse<T = Record<string, unknown>>(body: string): T[] {
  return body
    .split('\n\n')
    .map((block) => block.split('\n').find((line) => line.startsWith('data: ')))
    .filter((line): line is string => !!line)
    .map((line) => JSON.parse(line.slice('data: '.length)) as T);
}
