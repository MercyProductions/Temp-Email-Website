import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiRequestError } from '../api.js';
import * as storage from '../lib/storage.js';
import AddressCard from '../components/AddressCard.jsx';
import MessageList from '../components/MessageList.jsx';
import MessageView from '../components/MessageView.jsx';
import RecentInboxes from '../components/RecentInboxes.jsx';
import Toast from '../components/Toast.jsx';

/**
 * The dashboard. Owns the active inbox (creds + server metadata), the
 * message list, the SSE subscription, and all inbox actions. Also handles
 * recovery links (/inbox/:id#<token>): the token travels in the URL fragment
 * so it is never sent to any server.
 */
export default function Home() {
  const { inboxId: routeInboxId } = useParams();

  const [creds, setCreds] = useState(null);        // {id, address, token, ...} from localStorage
  const [meta, setMeta] = useState(null);          // server-side inbox metadata
  const [status, setStatus] = useState('loading'); // loading | ready | expired | error
  const [errorMsg, setErrorMsg] = useState('');
  const [lostAddress, setLostAddress] = useState(null); // reclaimable address after INBOX_NOT_FOUND
  const [domains, setDomains] = useState([]);
  const [creating, setCreating] = useState(false);

  const [messages, setMessages] = useState(null);  // null = loading
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);  // full message
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [highlightId, setHighlightId] = useState(null); // newly-arrived message pulse
  const [toast, setToast] = useState(null);
  const [recentsVersion, setRecentsVersion] = useState(0); // bump to refresh RecentInboxes

  const didInit = useRef(false);

  const notify = useCallback((text, tone = 'info') => {
    setToast({ text, tone, key: Date.now() });
  }, []);

  /** Bind the dashboard to an inbox we hold credentials for. */
  const openInbox = useCallback(async (c) => {
    setStatus('loading');
    setMeta(null);
    setMessages(null);
    setSelected(null);
    setSelectedId(null);
    try {
      const m = await api.getInbox(c.id, c.token);
      c = { ...c, address: m.address, createdAt: m.createdAt, expiresAt: m.expiresAt };
      setCreds(c);
      storage.saveInbox(c);
      setRecentsVersion((v) => v + 1);
      setMeta(m);
      if (m.expired) {
        setStatus('expired');
        setMessages([]);
        return;
      }
      setStatus('ready');
      const list = await api.listMessages(c.id, c.token);
      setMessages(list.messages);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'INBOX_EXPIRED') {
        setCreds(c);
        setStatus('expired');
        setMessages([]);
      } else if (err instanceof ApiRequestError && err.code === 'INBOX_NOT_FOUND') {
        storage.removeInbox(c.id);
        setRecentsVersion((v) => v + 1);
        setStatus('error');
        setErrorMsg('That inbox no longer exists — it expired and was deleted.');
        // If we still know the address, the user can claim it again.
        setLostAddress(c.address?.includes('@') ? c.address : null);
      } else {
        setStatus('error');
        setErrorMsg(err.message);
      }
    }
  }, []);

  /**
   * Create a brand-new inbox and switch to it. Pass `localPart` to claim a
   * specific address — including reclaiming one whose inbox expired.
   * Returns true on success so callers can clear their inputs.
   */
  const generate = useCallback(async ({ domain, ttlSeconds, localPart } = {}) => {
    setCreating(true);
    try {
      const created = await api.createInbox({ domain, ttlSeconds, localPart });
      const c = {
        id: created.id,
        address: created.address,
        token: created.token,
        createdAt: created.createdAt,
        expiresAt: created.expiresAt,
      };
      storage.saveInbox(c);
      // A reclaimed address gets a NEW inbox id — drop stale entries for the
      // same address so "Recent inboxes" doesn't list a dead twin.
      storage.listInboxes()
        .filter((i) => i.address === c.address && i.id !== c.id)
        .forEach((i) => storage.removeInbox(i.id));
      setRecentsVersion((v) => v + 1);
      setCreds(c);
      setMeta(created);
      setMessages([]);
      setSelected(null);
      setSelectedId(null);
      setStatus('ready');
      notify(`Inbox ready: ${created.address}`, 'success');
      return true;
    } catch (err) {
      if (status === 'loading') { setStatus('error'); setErrorMsg(err.message); }
      notify(err.message, 'error');
      return false;
    } finally {
      setCreating(false);
    }
  }, [notify, status]);

  /** Claim an address again after its inbox expired (fresh inbox + token). */
  const reclaim = useCallback((address, ttlSeconds) => {
    const [localPart, domain] = address.split('@');
    return generate({ localPart, domain, ttlSeconds });
  }, [generate]);

  // ---- bootstrap: recovery link > stored current inbox > create new ----
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;

    api.domains().then((d) => setDomains(d.domains)).catch(() => {});

    if (routeInboxId) {
      // Recovery link: token in the #fragment (preferred) or already stored.
      const fragToken = window.location.hash.slice(1);
      const stored = storage.getInboxCreds(routeInboxId);
      const token = fragToken || stored?.token;
      if (!token) {
        setStatus('error');
        setErrorMsg('This recovery link is missing its access token (the part after #).');
        return;
      }
      // Scrub the token from the address bar once captured.
      if (fragToken) window.history.replaceState(null, '', `/inbox/${routeInboxId}`);
      openInbox({ id: routeInboxId, address: stored?.address ?? '…', token });
      return;
    }

    const current = storage.getCurrentInbox();
    if (current && new Date(current.expiresAt) > new Date()) {
      openInbox(current);
    } else {
      generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- live updates over SSE ----
  useEffect(() => {
    if (!creds || status !== 'ready') return;
    const source = api.events(creds.id, creds.token);

    source.addEventListener('message', (e) => {
      const { message } = JSON.parse(e.data);
      setMessages((prev) => [message, ...(prev ?? [])]);
      setHighlightId(message.id);
      notify(`New email from ${message.from.name || message.from.address}`, 'mail');
      setTimeout(() => setHighlightId(null), 2000);
    });
    const onGone = () => { setStatus('expired'); source.close(); };
    source.addEventListener('expired', onGone);
    source.addEventListener('deleted', onGone);

    return () => source.close();
  }, [creds, status, notify]);

  // Unread count in the tab title.
  useEffect(() => {
    const unread = (messages ?? []).filter((m) => !m.read).length;
    document.title = unread > 0 ? `(${unread}) OmniMod Temp Email` : 'OmniMod Temp Email — Disposable Inboxes';
  }, [messages]);

  // ---- actions ----
  const openMessage = useCallback(async (messageId) => {
    if (!creds) return;
    setSelectedId(messageId);
    setLoadingMessage(true);
    try {
      const full = await api.getMessage(creds.id, creds.token, messageId);
      setSelected(full);
      setMessages((prev) => prev?.map((m) => (m.id === messageId ? { ...m, read: true } : m)));
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingMessage(false);
    }
  }, [creds, notify]);

  const deleteMessage = useCallback(async (messageId) => {
    if (!creds) return;
    try {
      await api.deleteMessage(creds.id, creds.token, messageId);
      setMessages((prev) => prev?.filter((m) => m.id !== messageId));
      if (selectedId === messageId) { setSelected(null); setSelectedId(null); }
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [creds, selectedId, notify]);

  const extend = useCallback(async (ttlSeconds) => {
    if (!creds) return;
    try {
      const r = await api.extendInbox(creds.id, creds.token, ttlSeconds);
      setMeta((m) => (m ? { ...m, expiresAt: r.expiresAt } : m));
      storage.updateExpiry(creds.id, r.expiresAt);
      setRecentsVersion((v) => v + 1);
      notify('Inbox lifetime extended', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [creds, notify]);

  const destroyInbox = useCallback(async () => {
    if (!creds) return;
    if (!window.confirm(`Permanently delete ${creds.address} and all its messages?`)) return;
    try {
      await api.deleteInbox(creds.id, creds.token);
    } catch { /* already gone is fine */ }
    storage.removeInbox(creds.id);
    setRecentsVersion((v) => v + 1);
    notify('Inbox deleted', 'success');
    generate();
  }, [creds, generate, notify]);

  const switchInbox = useCallback((c) => {
    storage.setCurrentInbox(c.id);
    openInbox(c);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [openInbox]);

  const removeRecent = useCallback((id) => {
    storage.removeInbox(id);
    setRecentsVersion((v) => v + 1);
  }, []);

  // ---- render ----
  if (status === 'error') {
    return (
      <div className="max-w-lg mx-auto mt-16 text-center animate-fade-up">
        <div className="card p-8">
          <p className="text-4xl mb-3">📭</p>
          <h1 className="text-lg font-semibold text-white mb-1.5">Inbox unavailable</h1>
          <p className="text-sm text-zinc-400 mb-6">{errorMsg}</p>
          <div className="flex flex-col items-center gap-2.5">
            {lostAddress && (
              <button
                onClick={() => { setLostAddress(null); reclaim(lostAddress); }}
                disabled={creating}
                className="btn-arcane px-4 py-2 rounded-xl disabled:opacity-50 text-white text-sm font-semibold"
                title="Claim this address again — a fresh inbox with a new private link; old messages are gone."
              >
                <span className="relative z-10">Reclaim <span className="font-mono">{lostAddress}</span></span>
              </button>
            )}
            <button
              onClick={() => { setLostAddress(null); generate(); }}
              disabled={creating}
              className={lostAddress
                ? 'px-4 py-2 rounded-xl bg-panel-2 border border-edge hover:border-edge-bright disabled:opacity-50 text-zinc-300 text-sm font-semibold transition-colors'
                : 'btn-arcane px-4 py-2 rounded-xl disabled:opacity-50 text-white text-sm font-semibold'}
            >
              {creating ? 'Generating…' : 'Generate a new inbox'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AddressCard
        creds={creds}
        meta={meta}
        status={status}
        domains={domains}
        creating={creating}
        onGenerate={generate}
        onReclaim={reclaim}
        onExtend={extend}
        onDelete={destroyInbox}
        onNotify={notify}
      />

      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <div className="space-y-5 min-w-0">
          <MessageList
            messages={messages}
            status={status}
            selectedId={selectedId}
            highlightId={highlightId}
            onOpen={openMessage}
            onDelete={deleteMessage}
          />
          <RecentInboxes
            key={recentsVersion}
            activeId={creds?.id}
            onOpen={switchInbox}
            onReclaim={reclaim}
            onRemove={removeRecent}
          />
        </div>
        <MessageView
          message={selected}
          loading={loadingMessage}
          hasMessages={(messages?.length ?? 0) > 0}
          onDelete={deleteMessage}
        />
      </div>

      {toast && <Toast key={toast.key} text={toast.text} tone={toast.tone} onDone={() => setToast(null)} />}
    </div>
  );
}
