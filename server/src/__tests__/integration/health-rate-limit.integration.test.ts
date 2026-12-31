import request from 'supertest';

// The global limiter in app/setup.ts allows 100 requests per 15 minutes and IP.
const GLOBAL_LIMIT = 100;

jest.mock('../../services/database', () => ({
  dbGet: jest.fn(),
  dbRun: jest.fn(),
  dbAll: jest.fn(),
}));

// The SQLite store opens its file asynchronously and throws from a callback on
// failure, which would crash whichever suite runs next. Sessions are irrelevant here.
jest.mock('connect-sqlite3', () => (session: { MemoryStore: unknown }) => session.MemoryStore);

describe('health checks and global rate limit', () => {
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
