import { randomBytes } from 'node:crypto';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { config } from '../config.js';
import * as store from '../store.js';
import { bus } from '../events/bus.js';
import { sanitizeEmailHtml } from '../lib/sanitize.js';

/**
 * Inbound-only SMTP receiver.
 *
 * This is where mail enters the system. In production, MX records for your
 * domain(s) point at this process on port 25 (see README for DNS setup).
 *
 * Anti-abuse / anti-relay properties:
 *  - RCPT TO is validated against live, non-expired inboxes in OUR domains;
 *    everything else is rejected at RCPT time. The server never forwards or
 *    sends mail anywhere, so it cannot be used as an open relay.
 *  - No AUTH is offered or accepted (authOptional + we never handle auth).
 *  - Message size is capped (config.maxMessageBytes) and enforced by
 *    smtp-server's `size` option.
 *  - Attachments are intentionally NOT stored in v1 (documented limitation);
 *    only text and sanitized HTML bodies are kept.
 */
export function startSmtpServer() {
  const server = new SMTPServer({
    name: config.domains[0],
    banner: 'OmniMod Temp Email inbound server',
    disabledCommands: ['AUTH', 'STARTTLS'], // receive-only, plaintext hop; TLS terminates at the edge in prod
    size: config.maxMessageBytes,
    disableReverseLookup: true,

    // Gate each recipient: only live inboxes on our domains accept mail.
    onRcptTo(address, session, callback) {
      const inbox = store.getInboxByAddress(address.address);
      if (!inbox || store.isExpired(inbox)) {
        const err = new Error('Mailbox unavailable');
        err.responseCode = 550;
        return callback(err);
      }
      return callback();
    },

    onData(stream, session, callback) {
      parseAndStore(stream, session)
        .then(() => callback())
        .catch((err) => {
          console.error('[smtp] failed to process message:', err.message);
          const rejection = new Error('Message could not be processed');
          rejection.responseCode = 451; // transient failure
          callback(rejection);
        });
    },
  });

  server.on('error', (err) => console.error('[smtp] server error:', err.message));

  server.listen(config.smtpPort, config.smtpHost, () => {
    console.log(`[smtp] listening on ${config.smtpHost}:${config.smtpPort}`);
  });
  return server;
}

async function parseAndStore(stream, session) {
  const parsed = await simpleParser(stream, { skipImageLinks: true });

  // A single SMTP transaction can address several of our inboxes at once.
  for (const rcpt of session.envelope.rcptTo) {
    const inbox = store.getInboxByAddress(rcpt.address);
    if (!inbox || store.isExpired(inbox)) continue; // raced expiry between RCPT and DATA

    const message = {
      id: randomBytes(12).toString('base64url'),
      inboxId: inbox.id,
      fromAddress: parsed.from?.value?.[0]?.address ?? session.envelope.mailFrom?.address ?? '',
      fromName: parsed.from?.value?.[0]?.name ?? '',
      toAddress: rcpt.address.toLowerCase(),
      subject: parsed.subject ?? '(no subject)',
      textBody: parsed.text ?? '',
      htmlBody: sanitizeEmailHtml(parsed.html || null), // sanitize ONCE, at the door
      rawSize: stream.sizeExceeded ? config.maxMessageBytes : (stream.byteLength ?? 0),
      receivedAt: Date.now(),
    };

    store.insertMessage(message);

    // Wake any live SSE streams for this inbox.
    bus.emit(`inbox:${inbox.id}`, {
      type: 'message',
      message: store.serializeMessageSummary({
        id: message.id,
        from_address: message.fromAddress,
        from_name: message.fromName,
        subject: message.subject,
        text_body: message.textBody,
        received_at: message.receivedAt,
        is_read: 0,
      }),
    });

    console.log(`[smtp] delivered message to ${message.toAddress}`);
  }
}
