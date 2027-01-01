import fs from 'fs';

const certMock = jest.fn((account: unknown) => ({ account }));
const initializeAppMock = jest.fn();
const sendMock = jest.fn();
const sendEachForMulticastMock = jest.fn();
const dbRunMock = jest.fn();

jest.mock('firebase-admin/app', () => ({
  cert: (account: unknown) => certMock(account),
  initializeApp: (options: unknown) => initializeAppMock(options),
}));
jest.mock('firebase-admin/messaging', () => ({
  getMessaging: () => ({ send: sendMock, sendEachForMulticast: sendEachForMulticastMock }),
}));
jest.mock('@parse/node-apn', () => ({ Provider: jest.fn(), Notification: jest.fn() }));
jest.mock('../../services/database', () => ({
  dbRun: (sql: string, params: unknown[]) => dbRunMock(sql, params),
}));
jest.mock('../../utils/logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const data = {
  emergencyId: 'e1',
  emergencyNumber: '1',
  emergencyDate: '2027-01-01T00:00:00Z',
  emergencyKeyword: 'F1',
  emergencyDescription: 'Test',
  emergencyLocation: 'Test',
  groups: '',
};

const fcmError = (code: string) => Object.assign(new Error(code), { code: `messaging/${code}` });

describe('FCM notifications', () => {
  const previousEnv = process.env;
  const accountPath = '/app/config/service-account.json';
  const account = { project_id: 'test' };

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    const { existsSync, readFileSync } = fs;
    jest.spyOn(fs, 'existsSync').mockImplementation((p) => p === accountPath || existsSync(p));
    jest.spyOn(fs, 'readFileSync').mockImplementation(((p: string, options: BufferEncoding) =>
      p === accountPath ? JSON.stringify(account) : readFileSync(p, options)) as never);
    process.env = {
      ...previousEnv,
      ENABLE_FCM: 'true',
      ENABLE_APNS: 'false',
      FCM_SERVICE_ACCOUNT_PATH: accountPath,
    };
  });

  afterEach(() => {
    process.env = previousEnv;
    jest.restoreAllMocks();
  });

  const loadService = async () => (await import('../../services/push-notification')).pushNotificationService;

  it('initializes the app with the service account', async () => {
    const service = await loadService();

    expect(certMock).toHaveBeenCalledWith(account);
    expect(initializeAppMock).toHaveBeenCalledTimes(1);
    expect(service.getStatus()).toEqual({ fcm: true, apns: false });
  });

  it('retries a single message after a transient error', async () => {
    const service = await loadService();
    sendMock.mockRejectedValueOnce(fcmError('server-unavailable')).mockResolvedValueOnce('id');

    await expect(service.sendFCMNotification('token', 't', 'b', data)).resolves.toBe(true);
    expect(sendMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a permanent error', async () => {
    const service = await loadService();
    sendMock.mockRejectedValue(fcmError('invalid-argument'));

    await expect(service.sendFCMNotification('token', 't', 'b', data)).resolves.toBe(false);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('removes only unregistered tokens after a bulk send', async () => {
    const service = await loadService();
    sendEachForMulticastMock.mockResolvedValue({
      successCount: 1,
      failureCount: 2,
      responses: [
        { success: true },
        { success: false, error: fcmError('registration-token-not-registered') },
        { success: false, error: fcmError('internal-error') },
      ],
    });

    const result = await service.sendBulkFCMNotification(['ok', 'stale', 'busy'], 't', 'b', data);

    expect(result.successCount).toBe(1);
    expect(dbRunMock).toHaveBeenCalledTimes(1);
    expect(dbRunMock).toHaveBeenCalledWith(expect.stringContaining('fcm_token = NULL'), ['stale']);
  });
});
