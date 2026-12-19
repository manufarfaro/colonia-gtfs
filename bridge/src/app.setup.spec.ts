import { Controller, Get } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from './app.setup';

@Controller('ping')
class PingController {
  @Get()
  ping(): { ok: true } {
    return { ok: true };
  }
}

describe('configureApp', () => {
  it('removes the X-Powered-By header from responses', async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [PingController] }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    try {
      const res = await request(app.getHttpServer()).get('/ping').expect(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it('is what removes it: an unconfigured app still advertises Express', async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [PingController] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    try {
      const res = await request(app.getHttpServer()).get('/ping').expect(200);
      expect(res.headers['x-powered-by']).toBe('Express');
    } finally {
      await app.close();
    }
  });
});
