import type { INestApplication } from '@nestjs/common';

interface ExpressLike {
  disable?: (setting: string) => unknown;
}

/** HTTP-level settings shared by the real bootstrap and the specs. */
export function configureApp(app: INestApplication): void {
  // Do not advertise the framework behind the feed endpoints.
  const instance = app.getHttpAdapter().getInstance() as ExpressLike;
  instance.disable?.('x-powered-by');
}
