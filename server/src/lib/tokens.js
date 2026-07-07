import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

/**
 * Inbox access token system.
 *
 * There is no user account model: possession of the token IS the credential.
 * - Inbox ids are 12-byte random, base64url — public, guessing-resistant.
 * - Access tokens are 32-byte random, base64url — returned to the client
 *   exactly once at creation time. Only a SHA-256 hash is persisted, so a
 *   database leak does not leak usable credentials.
 */

export function generateInboxId() {
  return randomBytes(12).toString('base64url');
}

export function generateAccessToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Constant-time comparison of a presented token against a stored hash. */
export function verifyToken(presentedToken, storedHash) {
  if (typeof presentedToken !== 'string' || presentedToken.length === 0) return false;
  const presented = Buffer.from(hashToken(presentedToken), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return presented.length === stored.length && timingSafeEqual(presented, stored);
}
