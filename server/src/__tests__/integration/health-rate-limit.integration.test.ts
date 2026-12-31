import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

// The global limiter in app/setup.ts allows 100 requests per 15 minutes and IP.
const GLOBAL_LIMIT = 100;

jest.mock('../../services/database', () => ({
  dbGet: jest.fn(),
  dbRun: jest.fn(),
  dbAll: jest.fn(),
}));

describe('health checks and global rate limit', () => {
  let dataDir: string;
  const previousDatabasePath = process.env.DATABASE_PATH;

  beforeAll(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-messenger-health-'));
    process.env.DATABASE_PATH = path.join(dataDir, 'test.db');
  });

  afterAll(() => {
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it('never rate limits /health while other routes stay limited', async () => {
    const { createConfiguredApp } = await import('../../app/setup');
    const { app } = createConfiguredApp();

    for (let i = 0; i < GLOBAL_LIMIT + 5; i += 1) {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
    }

    let last = 0;
    for (let i = 0; i < GLOBAL_LIMIT + 1; i += 1) {
      last = (await request(app).get('/register')).status;
    }
    expect(last).toBe(429);
    expect((await request(app).get('/health')).status).toBe(200);
  });
});
