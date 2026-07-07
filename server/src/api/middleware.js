import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { verifyToken } from '../lib/tokens.js';
import * as store from '../store.js';
import { ApiError, errors } from './errors.js';

/**
 * API auth: an inbox is readable/deletable only with its access token.
 *
 * Accepted forms (checked in order):
 *   Authorization: Bearer <token>     — preferred for API clients
 *   X-Inbox-Token: <token>            — convenience header
 *   ?token=<token>                    — required for EventSource (SSE), which
 *                                       cannot set request headers
 *
 * NOTE: tokens in query strings can leak via logs. This app deliberately does
 * not log request URLs (see index.js), and browsers never put the SSE URL in
 * history. Recovery links put the token in the URL *fragment*, which is never
 * sent to the server.
 */
function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  if (typeof req.headers['x-inbox-token'] === 'string') return req.headers['x-inbox-token'].trim();
  if (typeof req.query.token === 'string') return req.query.token.trim();
  return null;
}

/**
 * Loads req.inbox from :id and enforces token ownership.
 * Order matters: token is checked BEFORE revealing whether the inbox is
 * expired, so unauthenticated callers can't probe inbox lifecycle state.
 * Pass { allowExpired: true } for endpoints that must work on expired
 * inboxes (metadata, delete).
 */
export function requireInbox({ allowExpired = false } = {}) {
  return (req, _res, next) => {
    const inbox = store.getInbox(req.params.id);
    if (!inbox) throw errors.notFound();

    const token = extractToken(req);
    if (!token || !verifyToken(token, inbox.token_hash)) throw errors.invalidToken();

    if (!allowExpired && store.isExpired(inbox)) throw errors.expired();

    req.inbox = inbox;
    next();
  };
}

function rateLimitHandler(_req, res) {
  res.status(429).json({
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down and try again shortly.' },
  });
}

/** General per-IP limiter applied to the whole /api surface. */
export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** Stricter limiter for inbox creation — the main abuse vector (mass account signups). */
export const createLimiter = rateLimit({
  windowMs: config.rateLimit.createWindowMs,
  max: config.rateLimit.createMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** Final error formatter. Unknown errors are logged server-side, never leaked. */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  console.error('[api] unhandled error:', err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
}
