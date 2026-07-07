import { EventEmitter } from 'node:events';

/**
 * In-process event bus bridging the SMTP receiver / cleanup worker to SSE
 * subscribers. Events are namespaced per inbox id:
 *
 *   bus.emit(`inbox:${id}`, { type: 'message', message })  — new mail arrived
 *   bus.emit(`inbox:${id}`, { type: 'expired' })            — inbox was purged
 *
 * For a multi-process deployment this would be swapped for Redis pub/sub;
 * the SSE handler only depends on this interface.
 */
export const bus = new EventEmitter();
bus.setMaxListeners(0); // one listener per open SSE connection — unbounded by design
