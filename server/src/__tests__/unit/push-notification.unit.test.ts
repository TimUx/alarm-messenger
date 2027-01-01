import fs from 'fs';
import os from 'os';
import path from 'path';

const providerMock = jest.fn();

jest.mock('@parse/node-apn', () => ({
  Provider: function Provider(options: unknown) {
    providerMock(options);
  },
  Notification: jest.fn(),
}));
jest.mock('firebase-admin/app', () => ({ cert: jest.fn(), initializeApp: jest.fn() }));
jest.mock('firebase-admin/messaging', () => ({ getMessaging: jest.fn() }));
jest.mock('../../services/database', () => ({ dbRun: jest.fn() }));
jest.mock('../../utils/logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

describe('APNs initialization', () => {
  const previousEnv = process.env;
  let keyDir: string;
  let exitSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.resetModules();
    providerMock.mockReset();
    keyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-messenger-apns-'));
    exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.env = {
      ...previousEnv,
      ENABLE_FCM: 'false',
      ENABLE_APNS: 'true',
      APNS_KEY_ID: 'AB12CD34EF',
      APNS_TEAM_ID: 'XY98ZW76VU',
      APNS_TOPIC: 'com.alarmmessenger',
    };
  });

  afterEach(() => {
    process.env = previousEnv;
    exitSpy.mockRestore();
    fs.rmSync(keyDir, { recursive: true, force: true });
  });

  it('accepts a key file outside /app/config', async () => {
    const keyPath = path.join(keyDir, 'AuthKey.p8');
    fs.writeFileSync(keyPath, 'test-key');
    process.env.APNS_KEY_PATH = keyPath;

    await import('../../services/push-notification');

    expect(exitSpy).not.toHaveBeenCalled();
    expect(providerMock).toHaveBeenCalledWith(
      expect.objectContaining({ token: expect.objectContaining({ key: keyPath }) }),
    );
  });

  it('keeps running without APNs when the key file is missing', async () => {
    process.env.APNS_KEY_PATH = path.join(keyDir, 'missing.p8');

    await import('../../services/push-notification');

    expect(exitSpy).not.toHaveBeenCalled();
    expect(providerMock).not.toHaveBeenCalled();
  });
});
