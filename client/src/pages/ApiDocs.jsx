import { useState } from 'react';
import { Copy, Check, KeyRound, Gauge, AlertCircle } from 'lucide-react';

/** Static, copy-friendly REST API documentation rendered in-app. */

const BASE = `${window.location.origin}/api`;

const ENDPOINTS = [
  {
    method: 'GET', path: '/api/domains', auth: false,
    title: 'List available domains',
    desc: 'Domains this service accepts mail for. Pass one when creating an inbox, or omit for the default.',
    example: `curl ${BASE}/domains`,
    response: `{
  "domains": ["tempmail.local", "dropbox.local"],
  "default": "tempmail.local"
}`,
  },
  {
    method: 'POST', path: '/api/inboxes', auth: false,
    title: 'Create a disposable inbox',
    desc: 'Returns the address plus a one-time access token — store it; it cannot be recovered later. Optional body fields: "domain", "ttlSeconds" (600, 3600, or 86400; default 3600), and "localPart" to claim a specific name (2–30 chars of a–z 0–9 . _ -). An address whose inbox EXPIRED can be claimed again — fresh inbox, new token, old messages gone. A live address returns 409 ADDRESS_TAKEN. Stricter rate limit applies.',
    example: `curl -X POST ${BASE}/inboxes \\
  -H "Content-Type: application/json" \\
  -d '{"ttlSeconds": 3600, "localPart": "my-signups"}'`,
    response: `{
  "id": "tTphSGFLBKArz6D9",
  "address": "quietfalcon83@tempmail.local",
  "domain": "tempmail.local",
  "createdAt": "2026-07-07T19:52:26.072Z",
  "expiresAt": "2026-07-07T20:52:26.072Z",
  "expired": false,
  "messageCount": 0,
  "unreadCount": 0,
  "maxLifetimeAt": "2026-07-10T19:52:26.072Z",
  "token": "PQcmAeAqV63b…",          // shown ONCE
  "recoveryUrl": "https://…/inbox/tTphSGFLBKArz6D9#PQcm…"
}`,
  },
  {
    method: 'GET', path: '/api/inboxes/:id', auth: true,
    title: 'Get inbox metadata',
    desc: 'Works on expired (not yet purged) inboxes too, so clients can show a clear "expired" state.',
    example: `curl ${BASE}/inboxes/INBOX_ID \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    response: `{
  "id": "tTphSGFLBKArz6D9",
  "address": "quietfalcon83@tempmail.local",
  "expiresAt": "2026-07-07T20:52:26.072Z",
  "expired": false,
  "messageCount": 2,
  "unreadCount": 1,
  ...
}`,
  },
  {
    method: 'GET', path: '/api/inboxes/:id/messages', auth: true,
    title: 'List messages',
    desc: 'Newest first. Summaries include sender, subject, a 140-char text preview, and read state.',
    example: `curl ${BASE}/inboxes/INBOX_ID/messages \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    response: `{
  "messages": [{
    "id": "PBjp5VJoW9zdWhJ0",
    "from": { "address": "noreply@example.com", "name": "Example App" },
    "subject": "Verify your account",
    "preview": "Hi there! Verify your account…",
    "receivedAt": "2026-07-07T19:53:06.048Z",
    "read": false
  }]
}`,
  },
  {
    method: 'GET', path: '/api/inboxes/:id/messages/:messageId', auth: true,
    title: 'Read a message',
    desc: 'Returns the full message. "html" is sanitized server-side (scripts, forms, and remote trackers removed). Marks the message read.',
    example: `curl ${BASE}/inboxes/INBOX_ID/messages/MESSAGE_ID \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    response: `{
  "id": "PBjp5VJoW9zdWhJ0",
  "from": { "address": "noreply@example.com", "name": "Example App" },
  "to": "quietfalcon83@tempmail.local",
  "subject": "Verify your account",
  "text": "Hi there! …",
  "html": "<div>…sanitized…</div>",
  "receivedAt": "2026-07-07T19:53:06.048Z",
  "read": true
}`,
  },
  {
    method: 'POST', path: '/api/inboxes/:id/extend', auth: true,
    title: 'Extend expiration',
    desc: 'Pushes expiry to now + ttlSeconds, capped at the server\'s max total lifetime (default 3 days from creation). Never shortens.',
    example: `curl -X POST ${BASE}/inboxes/INBOX_ID/extend \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"ttlSeconds": 86400}'`,
    response: `{
  "id": "tTphSGFLBKArz6D9",
  "expiresAt": "2026-07-08T19:52:39.388Z"
}`,
  },
  {
    method: 'DELETE', path: '/api/inboxes/:id', auth: true,
    title: 'Delete an inbox',
    desc: 'Immediately and irreversibly deletes the inbox and all its messages.',
    example: `curl -X DELETE ${BASE}/inboxes/INBOX_ID \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    response: `{ "deleted": true }`,
  },
  {
    method: 'GET', path: '/api/inboxes/:id/events', auth: true,
    title: 'Real-time stream (SSE)',
    desc: 'Server-Sent Events stream emitting "message" (new mail), "expired", and "deleted" events. EventSource cannot set headers, so pass the token as ?token=.',
    example: `curl -N "${BASE}/inboxes/INBOX_ID/events?token=YOUR_TOKEN"`,
    response: `event: message
data: {"type":"message","message":{"id":"…","subject":"…"}}`,
  },
];

const ERRORS = [
  ['401', 'INVALID_TOKEN', 'Missing or wrong access token.'],
  ['404', 'INBOX_NOT_FOUND', 'Inbox never existed or was purged.'],
  ['404', 'MESSAGE_NOT_FOUND', 'No such message in this inbox.'],
  ['400', 'VALIDATION_ERROR', 'Bad request body (e.g. unsupported ttlSeconds, domain, or localPart).'],
  ['409', 'ADDRESS_TAKEN', 'localPart is in use by a live inbox. Expired addresses are claimable.'],
  ['410', 'INBOX_EXPIRED', 'Inbox expired; messages are gone.'],
  ['429', 'RATE_LIMITED', 'Per-IP rate limit hit. Back off and retry.'],
];

const methodColors = {
  GET: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  POST: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  DELETE: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export default function ApiDocs() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fade-up">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">API Documentation</h1>
        <p className="text-sm text-zinc-400 mt-2 leading-relaxed max-w-2xl">
          Use OmniMod Temp Email from your own projects — test flows, receive
          verification emails, build integrations. Base URL: <code className="font-mono text-violet-300">{BASE}</code>
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <InfoCard icon={KeyRound} title="Authentication">
          Creating an inbox returns a one-time <b>access token</b>. Send it on every inbox
          request as <code className="font-mono text-violet-300">Authorization: Bearer &lt;token&gt;</code> (or
          <code className="font-mono text-violet-300"> ?token=</code> for SSE). Tokens are stored hashed
          server-side and cannot be recovered if lost.
        </InfoCard>
        <InfoCard icon={Gauge} title="Rate limits">
          Per-IP: general API requests and inbox creation are limited separately (defaults:
          120/min and 20/10&nbsp;min). A <code className="font-mono text-violet-300">429 RATE_LIMITED</code> response
          includes standard <code className="font-mono text-violet-300">RateLimit-*</code> headers.
        </InfoCard>
      </div>

      <section className="space-y-4">
        {ENDPOINTS.map((ep) => <Endpoint key={ep.method + ep.path} {...ep} />)}
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
          <AlertCircle className="size-4 text-violet-400" /> Error responses
        </h2>
        <p className="text-xs text-zinc-400 mb-4">
          Every error has the shape <code className="font-mono text-violet-300">{'{ "error": { "code", "message" } }'}</code>:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-zinc-500 border-b border-edge">
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Code</th>
                <th className="py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge/60">
              {ERRORS.map(([status, code, meaning]) => (
                <tr key={code + status}>
                  <td className="py-2.5 pr-4 font-mono text-zinc-400">{status}</td>
                  <td className="py-2.5 pr-4 font-mono text-violet-300">{code}</td>
                  <td className="py-2.5 text-zinc-400">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5 text-xs text-zinc-400 leading-relaxed">
        <h2 className="text-sm font-semibold text-white mb-2">Privacy &amp; retention</h2>
        <p>
          This is a <b>receive-only</b> service — it never sends email. Inboxes and all their messages
          are deleted automatically at expiry (extendable up to a server-configured maximum lifetime).
          Message HTML is sanitized at ingest: scripts, forms, iframes, and remote images (including
          tracking pixels) are stripped before storage. Anyone holding an inbox's token or recovery
          link can read that inbox — treat both as secrets. Expired addresses return to the public
          pool and are claimable first-come-first-served, so don't use a temp address anywhere you
          couldn't tolerate a stranger claiming it later.
        </p>
      </section>
    </div>
  );
}

function InfoCard({ icon: Icon, title, children }) {
  return (
    <div className="card p-5">
      <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-2">
        <Icon className="size-4 text-violet-400" /> {title}
      </h2>
      <p className="text-xs text-zinc-400 leading-relaxed">{children}</p>
    </div>
  );
}

function Endpoint({ method, path, auth, title, desc, example, response }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(example.replaceAll(' \\\n  ', ' '));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="card overflow-hidden">
      <header className="px-5 py-4 flex items-center gap-3 flex-wrap">
        <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold font-mono ${methodColors[method]}`}>
          {method}
        </span>
        <code className="font-mono text-[13px] text-zinc-200">{path}</code>
        {auth && (
          <span className="ml-auto text-[10px] uppercase tracking-wider font-semibold text-amber-300/80 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-0.5">
            token required
          </span>
        )}
      </header>
      <div className="px-5 pb-4 space-y-3">
        <p className="text-xs text-zinc-400 leading-relaxed"><b className="text-zinc-300">{title}.</b> {desc}</p>
        <div className="relative group">
          <pre className="rounded-xl bg-surface border border-edge/70 p-3.5 text-[12px] font-mono text-zinc-300 overflow-x-auto">{example}</pre>
          <button
            onClick={copy}
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-panel-2 border border-edge text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100 transition-all"
            title="Copy command"
          >
            {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
          </button>
        </div>
        <details className="group">
          <summary className="text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer select-none font-medium">
            Example response
          </summary>
          <pre className="mt-2 rounded-xl bg-surface border border-edge/70 p-3.5 text-[12px] font-mono text-zinc-400 overflow-x-auto">{response}</pre>
        </details>
      </div>
    </article>
  );
}
