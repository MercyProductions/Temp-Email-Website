import { useEffect, useState } from 'react';
import {
  Copy, Check, RefreshCw, Trash2, Link2, TimerReset, ChevronDown, Loader2, Clock,
} from 'lucide-react';
import { countdown, ttlLabel } from '../lib/time.js';

const TTL_OPTIONS = [600, 3600, 86400];

/** Hero card: the active disposable address plus every inbox-level action. */
export default function AddressCard({
  creds, meta, status, domains, creating, onGenerate, onReclaim, onExtend, onDelete, onNotify,
}) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [ttl, setTtl] = useState(3600);
  const [domain, setDomain] = useState('');
  const [customName, setCustomName] = useState('');
  const [, tick] = useState(0);

  const handleGenerate = async () => {
    const localPart = customName.trim().toLowerCase() || undefined;
    const ok = await onGenerate({ domain: domain || undefined, ttlSeconds: ttl, localPart });
    if (ok) setCustomName(''); // keep the name on failure (e.g. ADDRESS_TAKEN) so it can be tweaked
  };

  // 1s ticker drives the live countdown + lifetime bar.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (domains.length > 0 && !domain) setDomain(domains[0]);
  }, [domains, domain]);

  const copyText = async (text, setFlag, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 1800);
      if (label) onNotify(label, 'success');
    } catch {
      onNotify('Clipboard unavailable — copy manually', 'error');
    }
  };

  const recoveryUrl = creds
    ? `${window.location.origin}/inbox/${creds.id}#${creds.token}`
    : '';

  const remaining = meta ? countdown(meta.expiresAt) : null;
  const expired = status === 'expired' || (meta && !remaining);
  const loading = status === 'loading';

  // Lifetime progress: fraction of the current window still remaining.
  let lifeFrac = 0;
  if (meta && !expired) {
    const total = new Date(meta.expiresAt) - new Date(meta.createdAt);
    lifeFrac = Math.min(1, Math.max(0, (new Date(meta.expiresAt) - Date.now()) / total));
  }
  const barColor = lifeFrac > 0.5 ? 'from-violet-500 to-fuchsia-400'
    : lifeFrac > 0.2 ? 'from-amber-500 to-orange-400'
    : 'from-red-500 to-rose-400';

  return (
    <section className="card card-hero p-5 sm:p-7 animate-fade-up">
      <div className="flex flex-col lg:flex-row lg:items-center gap-6">
        {/* Address + status */}
        <div className="flex-1 min-w-0">
          <p className="font-display text-xs font-bold uppercase tracking-[0.28em] text-violet-300/80 mb-2.5">
            Your disposable address
          </p>

          <div className="flex items-center gap-3 flex-wrap">
            {loading ? (
              <div className="h-10 w-80 max-w-full rounded-lg bg-panel-2 animate-pulse" />
            ) : (
              <>
                <span className="font-mono text-xl sm:text-3xl font-bold text-chrome break-all select-all drop-shadow-[0_2px_8px_rgba(139,92,246,0.25)]">
                  {creds?.address}
                </span>
                <button
                  onClick={() => copyText(creds.address, setCopied, 'Address copied')}
                  className="btn-arcane shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold uppercase tracking-wider font-display"
                  title="Copy address"
                >
                  {copied ? <Check className="size-4 relative z-10" /> : <Copy className="size-4 relative z-10" />}
                  <span className="relative z-10">{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </>
            )}
          </div>

          {/* Lifetime bar */}
          {!loading && !expired && meta && (
            <div className="mt-4 h-1 rounded-full bg-panel-2 overflow-hidden max-w-xl">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-[width] duration-1000 ease-linear shadow-[0_0_8px_rgba(139,92,246,0.6)]`}
                style={{ width: `${lifeFrac * 100}%` }}
              />
            </div>
          )}

          <div className="mt-3 flex items-center gap-2 flex-wrap text-xs">
            {expired ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 text-red-300 border border-red-500/25 font-medium">
                  <Clock className="size-3" /> Expired — messages deleted
                </span>
                {creds?.address?.includes('@') && (
                  <button
                    onClick={() => onReclaim(creds.address, ttl)}
                    disabled={creating}
                    className="btn-arcane inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold uppercase tracking-wider font-display disabled:opacity-50"
                    title="Claim this address again — fresh inbox, new private link. Old messages are gone."
                  >
                    <RefreshCw className="size-3 relative z-10" />
                    <span className="relative z-10">Reclaim this address</span>
                  </button>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/10 text-violet-200 border border-violet-500/30 font-medium shadow-[0_0_12px_-4px_rgba(139,92,246,0.6)]">
                <span className="relative flex size-1.5">
                  <span className="animate-ping absolute inline-flex size-full rounded-full bg-violet-300 opacity-60" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-violet-300" />
                </span>
                Active {remaining && <>· expires in <b className="font-bold text-white">{remaining}</b></>}
              </span>
            )}
            {meta && (
              <span className="text-zinc-500">
                created {new Date(meta.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap lg:flex-col gap-2.5 shrink-0 lg:w-[300px]">
          {/* Optional custom name: claim a specific (or previously used) address */}
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !creating) handleGenerate(); }}
            placeholder="custom name (optional)"
            maxLength={30}
            spellCheck={false}
            className="w-full sm:w-48 lg:w-full px-3 py-2 rounded-xl bg-panel-2 border border-edge font-mono text-xs text-zinc-200 placeholder:text-zinc-600 hover:border-edge-bright focus:outline-none focus:border-violet-500 transition-colors"
            title="Pick your own name, e.g. my-signups — or re-enter an old one to claim that address again"
          />
          <div className="flex gap-2">
            {/* domain + ttl pickers feed the next generation */}
            <div className="relative">
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-panel-2 border border-edge text-xs text-zinc-300 hover:border-edge-bright focus:outline-none focus:border-violet-500 transition-colors cursor-pointer"
                title="Domain for new inboxes"
              >
                {domains.map((d) => <option key={d} value={d}>@{d}</option>)}
              </select>
              <ChevronDown className="size-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
            </div>
            <div className="relative">
              <select
                value={ttl}
                onChange={(e) => setTtl(Number(e.target.value))}
                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-panel-2 border border-edge text-xs text-zinc-300 hover:border-edge-bright focus:outline-none focus:border-violet-500 transition-colors cursor-pointer"
                title="Lifetime for new inboxes"
              >
                {TTL_OPTIONS.map((s) => <option key={s} value={s}>{ttlLabel(s)}</option>)}
              </select>
              <ChevronDown className="size-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleGenerate}
              disabled={creating}
              className="flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-b from-white to-zinc-300 text-zinc-900 hover:from-white hover:to-white disabled:opacity-50 text-xs font-bold uppercase tracking-wider font-display transition-all active:scale-95 shadow-[0_2px_12px_-2px_rgba(255,255,255,0.25)]"
            >
              {creating ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              New address
            </button>
            {!expired && creds && (
              <button
                onClick={() => onExtend(ttl)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-panel-2 border border-edge hover:border-edge-bright hover:shadow-[0_0_14px_-4px_rgba(139,92,246,0.5)] text-zinc-300 text-xs font-semibold transition-all"
                title={`Extend lifetime by ${ttlLabel(ttl)}`}
              >
                <TimerReset className="size-3.5" /> Extend
              </button>
            )}
          </div>

          {creds && (
            <div className="flex gap-2">
              <button
                onClick={() => copyText(recoveryUrl, setLinkCopied, 'Private recovery link copied — anyone with it can read this inbox')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-panel-2 border border-edge hover:border-edge-bright hover:shadow-[0_0_14px_-4px_rgba(139,92,246,0.5)] text-zinc-300 text-xs font-semibold transition-all"
                title="Copy a private link to reopen this inbox on any device. Anyone with the link can read this inbox."
              >
                {linkCopied ? <Check className="size-3.5 text-emerald-400" /> : <Link2 className="size-3.5" />}
                Recovery link
              </button>
              <button
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 hover:shadow-[0_0_14px_-4px_rgba(239,68,68,0.5)] text-red-300 text-xs font-semibold transition-all"
                title="Delete this inbox and all messages now"
              >
                <Trash2 className="size-3.5" /> Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
