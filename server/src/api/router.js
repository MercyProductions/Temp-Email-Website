import { Router } from 'express';
import { config } from '../config.js';
import * as store from '../store.js';
import { bus } from '../events/bus.js';
import { errors } from './errors.js';
import { requireInbox, createLimiter } from './middleware.js';

export const api = Router();

// ---------------------------------------------------------------- domains

api.get('/domains', (_req, res) => {
  res.json({ domains: store.listActiveDomains(), default: config.domains[0] });
});

// ---------------------------------------------------------------- inboxes

// Custom local parts: 2–30 chars of [a-z0-9._-], alphanumeric at both ends.
const LOCAL_PART_RE = /^[a-z0-9][a-z0-9._-]{0,28}[a-z0-9]$/;
// Role addresses that must never be claimable by users.
const RESERVED_LOCAL_PARTS = new Set([
  'postmaster', 'abuse', 'admin', 'administrator', 'root', 'hostmaster',
  'webmaster', 'security', 'noreply', 'no-reply', 'support', 'info',
]);

/**
 * POST /api/inboxes  { domain?, ttlSeconds?, localPart? }
 * Creates a disposable inbox. The `token` in the response is shown exactly
 * once — it is stored hashed and cannot be recovered later.
 *
 * Pass `localPart` to claim a specific address. An address whose previous
 * inbox EXPIRED can be claimed again (new inbox, new token, no old messages)
 * — this is how users return to an address after expiry. A live address
 * returns 409 ADDRESS_TAKEN.
 */
api.post('/inboxes', createLimiter, (req, res) => {
  const body = req.body ?? {};

  const domains = store.listActiveDomains();
  const domain = (body.domain ?? domains[0])?.toLowerCase();
  if (!domains.includes(domain)) {
    throw errors.validation(`Unknown domain "${body.domain}". Available: ${domains.join(', ')}`);
  }

  let ttlSeconds = config.ttlDefault;
  if (body.ttlSeconds !== undefined) {
    ttlSeconds = Number(body.ttlSeconds);
    if (!Number.isInteger(ttlSeconds) || !config.ttlOptions.includes(ttlSeconds)) {
      throw errors.validation(`ttlSeconds must be one of: ${config.ttlOptions.join(', ')}`);
    }
  }

  let localPart = null;
  if (body.localPart !== undefined && body.localPart !== null && body.localPart !== '') {
    if (typeof body.localPart !== 'string') throw errors.validation('localPart must be a string.');
    localPart = body.localPart.trim().toLowerCase();
    if (!LOCAL_PART_RE.test(localPart)) {
      throw errors.validation(
        'localPart must be 2–30 characters of letters, digits, dot, dash, or underscore, starting and ending with a letter or digit.',
      );
    }
    if (RESERVED_LOCAL_PARTS.has(localPart)) {
      throw errors.validation(`"${localPart}" is a reserved name.`);
    }
  }

  let created;
  try {
    created = store.createInbox({ domain, ttlSeconds, localPart });
  } catch (err) {
    if (err.code === 'ADDRESS_TAKEN') throw errors.addressTaken();
    throw err;
  }
  const { inbox, token } = created;
  res.status(201).json({
    ...store.serializeInbox(inbox),
    token,
    recoveryUrl: `${config.publicUrl}/inbox/${inbox.id}#${token}`,
  });
});

/** GET /api/inboxes/:id — metadata (works on expired inboxes so the UI can say so). */
api.get('/inboxes/:id', requireInbox({ allowExpired: true }), (req, res) => {
  res.json(store.serializeInbox(req.inbox));
});

/** POST /api/inboxes/:id/extend  { ttlSeconds? } — push expiry out (capped at max lifetime). */
api.post('/inboxes/:id/extend', requireInbox(), (req, res) => {
  let ttlSeconds = config.ttlDefault;
  const body = req.body ?? {};
  if (body.ttlSeconds !== undefined) {
    ttlSeconds = Number(body.ttlSeconds);
    if (!Number.isInteger(ttlSeconds) || !config.ttlOptions.includes(ttlSeconds)) {
      throw errors.validation(`ttlSeconds must be one of: ${config.ttlOptions.join(', ')}`);
    }
  }
  const expiresAt = store.extendInbox(req.inbox, ttlSeconds);
  res.json({ id: req.inbox.id, expiresAt: new Date(expiresAt).toISOString() });
});

/** DELETE /api/inboxes/:id — immediate, irreversible. */
api.delete('/inboxes/:id', requireInbox({ allowExpired: true }), (req, res) => {
  store.deleteInbox(req.inbox.id);
  bus.emit(`inbox:${req.inbox.id}`, { type: 'deleted' });
  res.json({ deleted: true });
});

// ---------------------------------------------------------------- messages

api.get('/inboxes/:id/messages', requireInbox(), (req, res) => {
  res.json({ messages: store.listMessages(req.inbox.id) });
});

api.get('/inboxes/:id/messages/:messageId', requireInbox(), (req, res) => {
  const message = store.getMessage(req.inbox.id, req.params.messageId);
  if (!message) throw errors.messageNotFound();
  store.markMessageRead(message.id);
  res.json(store.serializeMessageFull(message));
});

api.delete('/inboxes/:id/messages/:messageId', requireInbox(), (req, res) => {
  if (!store.deleteMessage(req.inbox.id, req.params.messageId)) throw errors.messageNotFound();
  res.json({ deleted: true });
});

// ---------------------------------------------------------------- SSE

/**
 * GET /api/inboxes/:id/events — Server-Sent Events stream.
 * Emits: `message` (new mail summary), `expired`, `deleted`, and comment
 * keep-alives every 25s so proxies don't kill the connection.
 * EventSource can't set headers, so the token arrives as ?token=.
 */
api.get('/inboxes/:id/events', requireInbox(), (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');

  const channel = `inbox:${req.inbox.id}`;
  const onEvent = (event) => {
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    if (event.type === 'deleted' || event.type === 'expired') res.end();
  };
  bus.on(channel, onEvent);

  const keepAlive = setInterval(() => res.write(': keep-alive\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    bus.off(channel, onEvent);
  });
});

// ---------------------------------------------------------------- misc

api.get('/health', (_req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});
