import jwt, { JwtPayload } from 'jsonwebtoken';
import { decodeSecret, resolveSecret } from '../utils/secrets';

const INVITE_TYP = 'device-registration-invite';

/** Lifetime of an invite; applies to both the JWT and the pending device row. */
const INVITE_TTL_SECONDS = 48 * 60 * 60;

/** Value for `devices.registration_expires_at` matching a freshly signed invite. */
export function registrationInviteExpiresAt(): string {
  return new Date(Date.now() + INVITE_TTL_SECONDS * 1000).toISOString();
}

function inviteSecret(): string {
  return resolveSecret('JWT_SECRET')
    || decodeSecret(process.env.API_SECRET_KEY)
    || 'change-me-in-production';
}

/** Short-lived JWT for web / email registration links (same claims as QR JSON). */
export function signRegistrationInvite(deviceToken: string, serverUrl: string): string {
  return jwt.sign(
    { typ: INVITE_TYP, deviceToken, serverUrl },
    inviteSecret(),
    { expiresIn: INVITE_TTL_SECONDS, algorithm: 'HS256' },
  );
}

export function verifyRegistrationInvite(token: string): { deviceToken: string; serverUrl: string } | null {
  try {
    const decoded = jwt.verify(token, inviteSecret()) as JwtPayload;
    if (
      decoded.typ !== INVITE_TYP
      || typeof decoded.deviceToken !== 'string'
      || typeof decoded.serverUrl !== 'string'
      || !decoded.deviceToken
      || !decoded.serverUrl
    ) {
      return null;
    }
    return { deviceToken: decoded.deviceToken, serverUrl: decoded.serverUrl };
  } catch {
    return null;
  }
}
