import { useMemo } from 'react';
import { Loader2, Trash2, MailOpen } from 'lucide-react';

/**
 * Reading pane. HTML bodies were sanitized server-side at ingest; as defense
 * in depth they render inside a sandboxed iframe that permits NO script
 * execution — only opening links in a new tab.
 */
export default function MessageView({ message, loading, hasMessages, onDelete }) {
  const srcDoc = useMemo(() => {
    if (!message?.html) return null;
    return `<!doctype html><html><head><meta charset="utf-8">
      <base target="_blank">
      <style>
        :root { color-scheme: dark; }
        body { margin: 16px; font-family: Inter, system-ui, sans-serif; font-size: 14px;
               line-height: 1.6; color: #d4d4d8; background: transparent; word-break: break-word; }
        a { color: #a78bfa; }
        img { max-width: 100%; height: auto; }
        table { max-width: 100%; }
      </style></head><body>${message.html}</body></html>`;
  }, [message]);

  return (
    <section className="card overflow-hidden min-h-[520px] flex flex-col animate-fade-up">
      {loading ? (
        <div className="flex-1 grid place-items-center text-zinc-500">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : !message ? (
        <div className="flex-1 grid place-items-center">
          <div className="text-center px-6">
            <div className="mx-auto mb-4 grid place-items-center size-14 rounded-2xl bg-panel-2 border border-edge shadow-[0_0_24px_-8px_rgba(139,92,246,0.4)]">
              <MailOpen className="size-6 text-violet-400/60" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-300">
              {hasMessages ? 'Select a message' : 'Nothing to read yet'}
            </h3>
            <p className="text-xs text-zinc-500 mt-1.5 max-w-xs leading-relaxed">
              {hasMessages
                ? 'Pick an email from the list to read it here.'
                : 'When an email arrives, open it here to view its full contents safely.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <header className="px-5 py-4 border-b border-edge/70 bg-gradient-to-r from-violet-500/[0.07] to-transparent">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white break-words">
                  {message.subject || '(no subject)'}
                </h2>
                <p className="text-xs text-zinc-400 mt-1.5">
                  <span className="font-medium text-zinc-300">
                    {message.from.name || message.from.address}
                  </span>
                  {message.from.name && <span className="text-zinc-500"> &lt;{message.from.address}&gt;</span>}
                </p>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  to {message.to} · {new Date(message.receivedAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => onDelete(message.id)}
                className="shrink-0 p-2 rounded-lg bg-panel-2 border border-edge text-zinc-500 hover:text-red-300 hover:border-red-500/30 transition-colors"
                title="Delete message"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto">
            {srcDoc ? (
              <iframe
                title="Email content"
                // No allow-scripts: sanitized HTML renders fully inert.
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={srcDoc}
                className="w-full h-full min-h-[420px] bg-transparent"
              />
            ) : (
              <pre className="px-5 py-4 text-[13px] leading-relaxed text-zinc-300 whitespace-pre-wrap font-sans">
                {message.text || '(empty message)'}
              </pre>
            )}
          </div>
        </>
      )}
    </section>
  );
}
