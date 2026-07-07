import { Inbox, Trash2, Loader2 } from 'lucide-react';
import { timeAgo } from '../lib/time.js';

/** Left pane: incoming message list with loading / empty / expired states. */
export default function MessageList({ messages, status, selectedId, highlightId, onOpen, onDelete }) {
  return (
    <section className="card overflow-hidden animate-fade-up">
      <header className="px-4 py-3 border-b border-edge/70 flex items-center justify-between bg-gradient-to-r from-violet-500/[0.07] to-transparent">
        <h2 className="font-display text-sm font-bold uppercase tracking-[0.18em] text-white flex items-center gap-2">
          <Inbox className="size-4 text-violet-400" /> Inbox
        </h2>
        {messages && messages.length > 0 && (
          <span className="text-[11px] text-zinc-500 font-medium">
            {messages.length} message{messages.length === 1 ? '' : 's'}
          </span>
        )}
      </header>

      <div className="max-h-[420px] overflow-y-auto">
        {status === 'expired' ? (
          <EmptyState icon="⌛" title="Inbox expired"
            body="This inbox reached its expiry and its messages were deleted. Generate a new address to keep going." />
        ) : messages === null ? (
          <div className="py-14 grid place-items-center text-zinc-500">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <EmptyState icon="📡" title="Waiting for emails…"
            body="Messages sent to your address appear here instantly. Keep this tab open — no refresh needed." pulse />
        ) : (
          <ul className="divide-y divide-edge/60">
            {messages.map((m) => (
              <li
                key={m.id}
                className={`group relative cursor-pointer transition-colors hover:bg-panel-2/70
                  ${selectedId === m.id ? 'bg-panel-2' : ''}
                  ${highlightId === m.id ? 'animate-new-mail' : ''}`}
                onClick={() => onOpen(m.id)}
              >
                <div className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={`text-[13px] truncate ${m.read ? 'text-zinc-400 font-medium' : 'text-white font-semibold'}`}>
                      {!m.read && <span className="inline-block size-1.5 rounded-full bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.9)] mr-1.5 align-middle" />}
                      {m.from.name || m.from.address || 'Unknown sender'}
                    </p>
                    <time className="text-[11px] text-zinc-500 shrink-0">{timeAgo(m.receivedAt)}</time>
                  </div>
                  <p className={`text-[13px] truncate mt-0.5 ${m.read ? 'text-zinc-500' : 'text-zinc-300'}`}>
                    {m.subject || '(no subject)'}
                  </p>
                  <p className="text-xs text-zinc-600 truncate mt-0.5">{m.preview}</p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(m.id); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 bg-panel border border-edge text-zinc-500 hover:text-red-300 hover:border-red-500/30 transition-all"
                  title="Delete message"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function EmptyState({ icon, title, body, pulse }) {
  return (
    <div className="py-12 px-6 text-center">
      <p className={`text-3xl mb-3 ${pulse ? 'animate-pulse' : ''}`}>{icon}</p>
      <h3 className="text-sm font-semibold text-zinc-300">{title}</h3>
      <p className="text-xs text-zinc-500 mt-1.5 max-w-xs mx-auto leading-relaxed">{body}</p>
    </div>
  );
}
