import { db } from './db.js';
import { config } from './config.js';
import { generateInboxId, generateAccessToken, hashToken } from './lib/tokens.js';
import { generateLocalPart } from './lib/addresses.js';

/**
 * Data access layer. All SQL lives here; routes and workers only call these
 * functions. Times are unix milliseconds throughout.
 */

// ---------- domains ----------

const qActiveDomains = db.prepare(`SELECT domain FROM domains WHERE active = 1 ORDER BY id`);

export function listActiveDomains() {
  return qActiveDomains.all().map((r) => r.domain);
}

// ---------- inboxes ----------

const qInsertInbox = db.prepare(`
  INSERT INTO inboxes (id, address, local_part, domain, token_hash, created_at, expires_at)
  VALUES (@id, @address, @localPart, @domain, @tokenHash, @createdAt, @expiresAt)
`);
const qInboxById = db.prepare(`SELECT * FROM inboxes WHERE id = ?`);
const qInboxByAddress = db.prepare(`SELECT * FROM inboxes WHERE address = ?`);
const qDeleteInbox = db.prepare(`DELETE FROM inboxes WHERE id = ?`);
const qExtendInbox = db.prepare(`UPDATE inboxes SET expires_at = ? WHERE id = ?`);
const qMessageCount = db.prepare(`SELECT COUNT(*) AS n FROM messages WHERE inbox_id = ?`);
const qUnreadCount = db.prepare(`SELECT COUNT(*) AS n FROM messages WHERE inbox_id = ? AND is_read = 0`);

/**
 * Create a new inbox. Returns the record plus the raw access token —
 * the only moment the raw token ever exists server-side.
 *
 * When `localPart` is given the caller is claiming a specific address
 * (including RE-claiming one whose previous inbox expired — that's how users
 * "come back" to an address). Claiming is first-come-first-served:
 *  - address held by a LIVE inbox      → throws { code: 'ADDRESS_TAKEN' }
 *  - address held by an EXPIRED inbox  → tombstone is deleted (its messages
 *    are already gone) and a fresh inbox + fresh token is issued
 */
export function createInbox({ domain, ttlSeconds, localPart = null }) {
  const now = Date.now();
  const token = generateAccessToken();
  const record = {
    id: generateInboxId(),
    domain,
    tokenHash: hashToken(token),
    createdAt: now,
    expiresAt: now + ttlSeconds * 1000,
  };

  if (localPart) {
    record.localPart = localPart;
    record.address = `${localPart}@${domain}`.toLowerCase();
    const claim = db.transaction(() => {
      const existing = qInboxByAddress.get(record.address);
      if (existing) {
        if (!isExpired(existing, now)) {
          const err = new Error('Address is in use by a live inbox');
          err.code = 'ADDRESS_TAKEN';
          throw err;
        }
        qDeleteInbox.run(existing.id); // expired → reclaimable; messages cascade (already purged)
      }
      qInsertInbox.run(record);
    });
    claim();
    return { inbox: qInboxById.get(record.id), token };
  }

  // Random address: retry on the (vanishingly rare) collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    record.localPart = generateLocalPart();
    record.address = `${record.localPart}@${domain}`.toLowerCase();
    try {
      qInsertInbox.run(record);
      return { inbox: qInboxById.get(record.id), token };
    } catch (err) {
      if (err.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw err;
    }
  }
  throw new Error('Failed to allocate a unique address after 5 attempts');
}

export function getInbox(id) {
  return qInboxById.get(id) ?? null;
}

export function getInboxByAddress(address) {
  return qInboxByAddress.get(address.toLowerCase()) ?? null;
}

export function deleteInbox(id) {
  return qDeleteInbox.run(id).changes > 0;
}

/**
 * Extend an inbox's expiry to now + ttlSeconds, capped at
 * created_at + MAX_LIFETIME so an inbox can't live forever.
 * Returns the new expires_at.
 */
export function extendInbox(inbox, ttlSeconds) {
  const cap = inbox.created_at + config.maxLifetime * 1000;
  const next = Math.min(Date.now() + ttlSeconds * 1000, cap);
  const expiresAt = Math.max(next, inbox.expires_at); // never shorten via extend
  qExtendInbox.run(expiresAt, inbox.id);
  return expiresAt;
}

export function isExpired(inbox, now = Date.now()) {
  return inbox.expires_at <= now;
}

export function inboxCounts(id) {
  return {
    messages: qMessageCount.get(id).n,
    unread: qUnreadCount.get(id).n,
  };
}

/** Public JSON shape for an inbox (never includes token_hash). */
export function serializeInbox(inbox) {
  const counts = inboxCounts(inbox.id);
  return {
    id: inbox.id,
    address: inbox.address,
    domain: inbox.domain,
    createdAt: new Date(inbox.created_at).toISOString(),
    expiresAt: new Date(inbox.expires_at).toISOString(),
    expired: isExpired(inbox),
    messageCount: counts.messages,
    unreadCount: counts.unread,
    maxLifetimeAt: new Date(inbox.created_at + config.maxLifetime * 1000).toISOString(),
  };
}

// ---------- messages ----------

const qInsertMessage = db.prepare(`
  INSERT INTO messages (id, inbox_id, from_address, from_name, to_address, subject,
                        text_body, html_body, raw_size, received_at)
  VALUES (@id, @inboxId, @fromAddress, @fromName, @toAddress, @subject,
          @textBody, @htmlBody, @rawSize, @receivedAt)
`);
const qMessagesForInbox = db.prepare(`
  SELECT id, from_address, from_name, subject, text_body, received_at, is_read
  FROM messages WHERE inbox_id = ? ORDER BY received_at DESC
`);
const qMessageById = db.prepare(`SELECT * FROM messages WHERE id = ? AND inbox_id = ?`);
const qMarkRead = db.prepare(`UPDATE messages SET is_read = 1 WHERE id = ?`);
const qDeleteMessage = db.prepare(`DELETE FROM messages WHERE id = ? AND inbox_id = ?`);
const qTrimInbox = db.prepare(`
  DELETE FROM messages WHERE inbox_id = @inboxId AND id NOT IN (
    SELECT id FROM messages WHERE inbox_id = @inboxId ORDER BY received_at DESC LIMIT @keep
  )
`);

export function insertMessage(msg) {
  qInsertMessage.run(msg);
  // Cap stored messages per inbox so one inbox can't balloon the database.
  qTrimInbox.run({ inboxId: msg.inboxId, keep: config.maxMessagesPerInbox });
}

export function listMessages(inboxId) {
  return qMessagesForInbox.all(inboxId).map(serializeMessageSummary);
}

export function getMessage(inboxId, messageId) {
  return qMessageById.get(messageId, inboxId) ?? null;
}

export function markMessageRead(messageId) {
  qMarkRead.run(messageId);
}

export function deleteMessage(inboxId, messageId) {
  return qDeleteMessage.run(messageId, inboxId).changes > 0;
}

export function serializeMessageSummary(m) {
  return {
    id: m.id,
    from: { address: m.from_address, name: m.from_name },
    subject: m.subject,
    preview: (m.text_body || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    receivedAt: new Date(m.received_at).toISOString(),
    read: !!m.is_read,
  };
}

export function serializeMessageFull(m) {
  return {
    id: m.id,
    inboxId: m.inbox_id,
    from: { address: m.from_address, name: m.from_name },
    to: m.to_address,
    subject: m.subject,
    text: m.text_body,
    html: m.html_body, // already sanitized at ingest time
    sizeBytes: m.raw_size,
    receivedAt: new Date(m.received_at).toISOString(),
    read: !!m.is_read,
  };
}

// ---------- cleanup ----------

const qExpiredInboxIds = db.prepare(`SELECT id FROM inboxes WHERE expires_at <= ?`);
const qHardDeleteExpired = db.prepare(`DELETE FROM inboxes WHERE expires_at <= ?`);

/**
 * Delete inboxes (and, via ON DELETE CASCADE, their messages) whose expiry
 * passed more than EXPIRED_RETENTION_SECONDS ago. Recently-expired inboxes
 * are kept so the API can answer 410 Gone instead of 404.
 * Returns ids that were removed (so live SSE streams can be closed).
 */
export function purgeExpired(now = Date.now()) {
  const cutoff = now - config.expiredRetentionSeconds * 1000;
  const ids = qExpiredInboxIds.all(cutoff).map((r) => r.id);
  if (ids.length > 0) qHardDeleteExpired.run(cutoff);
  return ids;
}
