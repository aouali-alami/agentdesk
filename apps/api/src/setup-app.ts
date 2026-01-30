import { INestApplication, ValidationPipe } from '@nestjs/common';

/**
 * Shared between main.ts and the e2e tests so both run the exact same pipeline.
 */
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
