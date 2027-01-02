import { Application } from 'express';
import logger from '../utils/logger';

/**
 * Configures which reverse proxies may set the client address via X-Forwarded-For.
 *
 * TRUST_PROXY is either the number of proxies in front of the server (usually 1) or a
 * comma-separated list of proxy addresses/subnets. It stays off by default: when the
 * server is reachable directly, trusting the header would let any client fake its
 * address and get around the rate limits. "true" is rejected for the same reason.
 */
export function applyTrustProxy(app: Application, value = process.env.TRUST_PROXY): void {
  const setting = (value ?? '').trim();
  if (setting === '' || setting === '0' || setting.toLowerCase() === 'false') {
    return;
  }

  try {
    if (/^\d+$/.test(setting)) {
      app.set('trust proxy', Number(setting));
    } else {
      app.set('trust proxy', setting.split(',').map((entry) => entry.trim()).filter(Boolean));
    }
    logger.info(`Trusting reverse proxy for client addresses (TRUST_PROXY=${setting})`);
  } catch (error: unknown) {
    // An alarm server should rather start with the strict default than not at all.
    app.set('trust proxy', false);
    logger.error(
      { err: error },
      'Ignoring invalid TRUST_PROXY. Use the number of proxies (e.g. 1) or a list of proxy addresses/subnets.',
    );
  }
}
