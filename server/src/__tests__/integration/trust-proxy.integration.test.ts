import type { Application } from 'express';
import express from 'express';
import request from 'supertest';
import { applyTrustProxy } from '../../app/trust-proxy';

const GLOBAL_LIMIT = 100;

jest.mock('../../services/database', () => ({
  dbGet: jest.fn(),
  dbRun: jest.fn(),
  dbAll: jest.fn(),
}));

jest.mock('connect-sqlite3', () => (session: { MemoryStore: unknown }) => session.MemoryStore);

async function createApp(trustProxy?: string): Promise<Application> {
  if (trustProxy === undefined) {
    delete process.env.TRUST_PROXY;
  } else {
    process.env.TRUST_PROXY = trustProxy;
  }
  const { createConfiguredApp } = await import('../../app/setup');
  return createConfiguredApp().app;
}

async function exhaustLimit(app: Application, forwardedFor: string): Promise<void> {
  for (let i = 0; i < GLOBAL_LIMIT; i += 1) {
    await request(app).get('/register').set('X-Forwarded-For', forwardedFor);
  }
}

const statusFor = async (app: Application, forwardedFor: string) =>
  (await request(app).get('/register').set('X-Forwarded-For', forwardedFor)).status;

describe('TRUST_PROXY', () => {
  const original = process.env.TRUST_PROXY;
  afterAll(() => {
    if (original === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = original;
    }
  });

  it('limits each client separately behind one trusted proxy', async () => {
    const app = await createApp('1');
    await exhaustLimit(app, '203.0.113.1');
    expect(await statusFor(app, '203.0.113.1')).toBe(429);
    expect(await statusFor(app, '203.0.113.2')).not.toBe(429);
    // Only the entry added by the proxy counts, not what the client sent itself.
    expect(await statusFor(app, '198.51.100.9, 203.0.113.1')).toBe(429);
  });

  it('ignores X-Forwarded-For by default so clients cannot evade the limit', async () => {
    const app = await createApp();
    await exhaustLimit(app, '203.0.113.1');
    expect(await statusFor(app, '203.0.113.2')).toBe(429);
  });

  it.each([
    ['loopback, 172.18.0.0/16', '203.0.113.7'],
    ['192.0.2.1', undefined],
    ['true', undefined],
    ['not-an-address', undefined],
    ['0', undefined],
    ['false', undefined],
  ])('TRUST_PROXY=%s resolves the client address to %s', async (value, expected) => {
    const app = express();
    applyTrustProxy(app, value);
    app.get('/ip', (req, res) => {
      res.json({ ip: req.ip });
    });
    const { ip } = (await request(app).get('/ip').set('X-Forwarded-For', '203.0.113.7')).body;
    if (expected) {
      expect(ip).toBe(expected);
    } else {
      expect(ip).toMatch(/127\.0\.0\.1$/);
    }
  });
});
