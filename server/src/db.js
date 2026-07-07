import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';

/**
 * SQLite storage. Schema is created idempotently on boot — for a service of
 * this size that doubles as the "migration": new columns/tables are added
 * here guarded by IF NOT EXISTS.
 */

mkdirSync(dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS domains (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    domain    TEXT    NOT NULL UNIQUE,
    active    INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS inboxes (
    id          TEXT    PRIMARY KEY,           -- public inbox id (URL-safe random)
    address     TEXT    NOT NULL UNIQUE,       -- full email address, lowercase
    local_part  TEXT    NOT NULL,
    domain      TEXT    NOT NULL,
    token_hash  TEXT    NOT NULL,              -- sha256 of the access token; raw token is never stored
    created_at  INTEGER NOT NULL,              -- unix ms
    expires_at  INTEGER NOT NULL               -- unix ms
  );
  CREATE INDEX IF NOT EXISTS idx_inboxes_address    ON inboxes(address);
  CREATE INDEX IF NOT EXISTS idx_inboxes_expires_at ON inboxes(expires_at);

  CREATE TABLE IF NOT EXISTS messages (
    id            TEXT    PRIMARY KEY,
    inbox_id      TEXT    NOT NULL REFERENCES inboxes(id) ON DELETE CASCADE,
    from_address  TEXT    NOT NULL DEFAULT '',
    from_name     TEXT    NOT NULL DEFAULT '',
    to_address    TEXT    NOT NULL DEFAULT '',
    subject       TEXT    NOT NULL DEFAULT '',
    text_body     TEXT    NOT NULL DEFAULT '',
    html_body     TEXT,                        -- sanitized HTML (null if the email had none)
    raw_size      INTEGER NOT NULL DEFAULT 0,
    received_at   INTEGER NOT NULL,            -- unix ms
    is_read       INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_messages_inbox ON messages(inbox_id, received_at DESC);
`);

// Seed / sync the domain table from config. Domains removed from the env stay
// in the table but are marked inactive so existing inboxes keep working.
const upsertDomain = db.prepare(
  `INSERT INTO domains (domain, active) VALUES (?, 1)
   ON CONFLICT(domain) DO UPDATE SET active = 1`
);
const deactivateOthers = db.prepare(
  `UPDATE domains SET active = 0 WHERE domain NOT IN (${config.domains.map(() => '?').join(',')})`
);
const syncDomains = db.transaction(() => {
  for (const d of config.domains) upsertDomain.run(d.toLowerCase());
  deactivateOthers.run(...config.domains.map((d) => d.toLowerCase()));
});
syncDomains();
