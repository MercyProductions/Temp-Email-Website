/**
 * Local inbox credential store — the "no login" model.
 *
 * Access tokens for every inbox generated in this browser live in
 * localStorage, so users can reopen recent inboxes from the same device.
 * Tokens never leave the device except inside API calls to this service.
 */

const KEY = 'tempmail.inboxes.v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && typeof data === 'object' && data.inboxes) return data;
  } catch { /* corrupted store — start fresh */ }
  return { currentId: null, inboxes: {} };
}

function persist(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

/** Save (or update) an inbox credential and make it the current one. */
export function saveInbox({ id, address, token, createdAt, expiresAt }) {
  const data = load();
  data.inboxes[id] = { id, address, token, createdAt, expiresAt, savedAt: new Date().toISOString() };
  data.currentId = id;
  persist(data);
}

export function updateExpiry(id, expiresAt) {
  const data = load();
  if (data.inboxes[id]) {
    data.inboxes[id].expiresAt = expiresAt;
    persist(data);
  }
}

export function removeInbox(id) {
  const data = load();
  delete data.inboxes[id];
  if (data.currentId === id) data.currentId = null;
  persist(data);
}

export function getInboxCreds(id) {
  return load().inboxes[id] ?? null;
}

export function getCurrentInbox() {
  const data = load();
  return data.currentId ? data.inboxes[data.currentId] ?? null : null;
}

export function setCurrentInbox(id) {
  const data = load();
  if (data.inboxes[id]) {
    data.currentId = id;
    persist(data);
  }
}

/** All saved inboxes, newest first. */
export function listInboxes() {
  return Object.values(load().inboxes).sort(
    (a, b) => new Date(b.savedAt) - new Date(a.savedAt),
  );
}
