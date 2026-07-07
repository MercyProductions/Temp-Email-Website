/**
 * Thin API client. All authenticated calls send the inbox access token as a
 * Bearer header; SSE uses ?token= because EventSource cannot set headers.
 */

const BASE = '/api';

export class ApiRequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code; // INBOX_NOT_FOUND | INBOX_EXPIRED | INVALID_TOKEN | RATE_LIMITED | ...
  }
}

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Could not reach the server.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiRequestError(res.status, err.code ?? 'UNKNOWN', err.message ?? res.statusText);
  }
  return data;
}

export const api = {
  domains: () => request('/domains'),
  createInbox: ({ domain, ttlSeconds, localPart } = {}) =>
    request('/inboxes', { method: 'POST', body: { domain, ttlSeconds, localPart } }),
  getInbox: (id, token) => request(`/inboxes/${id}`, { token }),
  extendInbox: (id, token, ttlSeconds) =>
    request(`/inboxes/${id}/extend`, { method: 'POST', token, body: { ttlSeconds } }),
  deleteInbox: (id, token) => request(`/inboxes/${id}`, { method: 'DELETE', token }),
  listMessages: (id, token) => request(`/inboxes/${id}/messages`, { token }),
  getMessage: (id, token, messageId) => request(`/inboxes/${id}/messages/${messageId}`, { token }),
  deleteMessage: (id, token, messageId) =>
    request(`/inboxes/${id}/messages/${messageId}`, { method: 'DELETE', token }),

  /** Live updates. Returns an EventSource emitting `message`, `expired`, `deleted`. */
  events: (id, token) =>
    new EventSource(`${BASE}/inboxes/${id}/events?token=${encodeURIComponent(token)}`),
};
