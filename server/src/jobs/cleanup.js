import { config } from '../config.js';
import * as store from '../store.js';
import { bus } from '../events/bus.js';

/**
 * Cleanup worker.
 *
 * Runs every CLEANUP_INTERVAL_SECONDS and does two things:
 *  1. Notifies live SSE subscribers of inboxes that just crossed expiry
 *     (so open tabs flip to the "expired" state in real time).
 *  2. Hard-deletes inboxes whose expiry passed more than
 *     EXPIRED_RETENTION_SECONDS ago (messages cascade-delete with them).
 *
 * The two-phase design lets the API return a meaningful 410 INBOX_EXPIRED
 * during the retention window instead of a confusing 404.
 */
export function startCleanupWorker() {
  const tick = () => {
    try {
      const purged = store.purgeExpired();
      for (const id of purged) {
        bus.emit(`inbox:${id}`, { type: 'expired' });
      }
      if (purged.length > 0) {
        console.log(`[cleanup] purged ${purged.length} expired inbox(es)`);
      }
    } catch (err) {
      console.error('[cleanup] tick failed:', err);
    }
  };

  const timer = setInterval(tick, config.cleanupIntervalSeconds * 1000);
  timer.unref(); // never keep the process alive just for cleanup
  console.log(`[cleanup] worker running every ${config.cleanupIntervalSeconds}s`);
  return timer;
}
