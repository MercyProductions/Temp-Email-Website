import { History, X, ArrowUpRight, RotateCcw } from 'lucide-react';
import { listInboxes } from '../lib/storage.js';
import { countdown } from '../lib/time.js';

/**
 * Inboxes previously generated in THIS browser (tokens live in localStorage —
 * that's the whole "account" model). Expired entries stay listed so their
 * address can be reclaimed (fresh inbox, same address). Remount via key=.
 */
export default function RecentInboxes({ activeId, onOpen, onReclaim, onRemove }) {
  const inboxes = listInboxes();
  if (inboxes.length === 0) return null;

  return (
    <section className="card overflow-hidden animate-fade-up">
      <header className="px-4 py-3 border-b border-edge/70 bg-gradient-to-r from-violet-500/[0.07] to-transparent">
        <h2 className="font-display text-sm font-bold uppercase tracking-[0.18em] text-white flex items-center gap-2">
          <History className="size-4 text-violet-400" /> Recent inboxes
          <span className="text-[11px] text-zinc-500 font-normal normal-case tracking-normal font-sans">on this device</span>
        </h2>
      </header>
      <ul className="divide-y divide-edge/60 max-h-64 overflow-y-auto">
        {inboxes.map((c) => {
          const live = countdown(c.expiresAt);
          const isActive = c.id === activeId;
          return (
            <li key={c.id} className="group flex items-center gap-2 px-4 py-2.5">
              <button
                onClick={() => !isActive && onOpen(c)}
                disabled={isActive}
                className="flex-1 min-w-0 text-left disabled:cursor-default"
                title={isActive ? 'Currently open' : live ? 'Reopen this inbox' : 'This inbox expired — you can reclaim its address'}
              >
                <p className={`font-mono text-xs truncate ${isActive ? 'text-violet-300' : 'text-zinc-300 group-hover:text-white'} transition-colors`}>
                  {c.address}
                  {!isActive && <ArrowUpRight className="inline size-3 ml-1 opacity-0 group-hover:opacity-60 transition-opacity" />}
                </p>
                <p className="text-[11px] mt-0.5">
                  {isActive ? (
                    <span className="text-violet-400/80">open now</span>
                  ) : live ? (
                    <span className="text-emerald-400/80">expires in {live}</span>
                  ) : (
                    <span className="text-zinc-600">expired</span>
                  )}
                </p>
              </button>
              {!live && !isActive && (
                <button
                  onClick={() => onReclaim(c.address)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-500/10 border border-violet-500/25 text-violet-300 hover:bg-violet-500/20 text-[10px] font-bold uppercase tracking-wider font-display transition-colors"
                  title="Claim this address again — fresh inbox, new private link. Old messages are gone."
                >
                  <RotateCcw className="size-3" /> Reclaim
                </button>
              )}
              <button
                onClick={() => onRemove(c.id)}
                className="p-1.5 rounded-lg text-zinc-600 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                title="Forget this inbox on this device (does not delete it on the server)"
              >
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
