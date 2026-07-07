import 'dotenv/config';
import { fileURLToPath } from 'node:url';

/**
 * Central configuration, sourced from environment variables.
 * See `.env.example` at the repo root for documentation of every knob.
 */

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Invalid integer for env var ${name}: "${raw}"`);
  return n;
}

function list(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

export const config = {
  // HTTP API
  port: int('PORT', 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Public URL of the frontend, used to build recovery links in API responses.
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:5173',

  // Inbound SMTP server (use 25 in production, an unprivileged port in dev)
  smtpPort: int('SMTP_PORT', 2525),
  smtpHost: process.env.SMTP_HOST || '0.0.0.0',
  // Max accepted message size in bytes (larger messages are rejected at SMTP time)
  maxMessageBytes: int('MAX_MESSAGE_BYTES', 1024 * 1024), // 1 MiB

  // Domains this service accepts mail for. First entry is the default.
  domains: list('DOMAINS', ['tempmail.local', 'dropbox.local']),

  // Storage
  dbPath: process.env.DB_PATH || fileURLToPath(new URL('../data/tempmail.db', import.meta.url)),

  // Inbox lifetime (seconds)
  ttlDefault: int('TTL_DEFAULT_SECONDS', 3600),        // 1 hour
  ttlOptions: list('TTL_OPTIONS_SECONDS', ['600', '3600', '86400']).map(Number),
  maxLifetime: int('MAX_LIFETIME_SECONDS', 259200),    // hard cap: 3 days from creation
  maxMessagesPerInbox: int('MAX_MESSAGES_PER_INBOX', 100),

  // Cleanup worker
  cleanupIntervalSeconds: int('CLEANUP_INTERVAL_SECONDS', 60),
  // Expired inboxes are kept (tombstoned) this long before hard deletion,
  // so the API can return a clear "expired" error instead of "not found".
  expiredRetentionSeconds: int('EXPIRED_RETENTION_SECONDS', 86400),

  // Rate limiting (per IP)
  rateLimit: {
    windowMs: int('RATE_LIMIT_WINDOW_MS', 60_000),
    max: int('RATE_LIMIT_MAX', 120),                 // general API requests / window
    createWindowMs: int('CREATE_RATE_LIMIT_WINDOW_MS', 600_000),
    createMax: int('CREATE_RATE_LIMIT_MAX', 20),     // inbox creations / window
  },
};
