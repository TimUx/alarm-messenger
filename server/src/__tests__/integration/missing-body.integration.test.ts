import request from 'supertest';

jest.mock('../../services/database', () => ({
  dbGet: jest.fn(),
  dbRun: jest.fn(),
  dbAll: jest.fn(),
}));
jest.mock('connect-sqlite3', () => (session: { MemoryStore: unknown }) => session.MemoryStore);

import { createConfiguredApp } from '../../app/setup';

describe('requests without a usable body', () => {
  const { app } = createConfiguredApp();

  it('answers 400 instead of 500 when a handler reads a missing body', async () => {
    const res = await request(app).post('/api/admin/init');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Username and password are required');
  });

  it('answers 400 when a validated route gets no body', async () => {
    const res = await request(app).post('/api/admin/login');
    expect(res.status).toBe(400);
    expect(res.body.error.fieldErrors).toHaveProperty('username');
  });

  it('answers 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/admin/init')
      .set('Content-Type', 'application/json')
      .send('{"username":');
    expect(res.status).toBe(400);
  });
});
