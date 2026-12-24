import { ERROR_CODES } from '@droply/shared';
import { API_URL } from '@/lib/config';

/** Errors only the client can see, alongside the server's ERROR_CODES. */
export const CLIENT_ERRORS = Object.freeze({
  unreachable: 'SERVER_UNREACHABLE',
  connectionFailed: 'CONNECTION_FAILED',
  disconnected: 'DISCONNECTED',
  badKey: 'BAD_KEY',
  protocol: 'PROTOCOL_ERROR',
  fileUnreadable: 'FILE_UNREADABLE',
});

export class DroplyError extends Error {
  constructor(code, message = code) {
    super(message);
    this.code = code;
  }
}

async function request(method, path, { body, hostToken, signal } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      signal,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(hostToken && { Authorization: `Bearer ${hostToken}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new DroplyError(CLIENT_ERRORS.unreachable);
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new DroplyError(data?.error?.code ?? ERROR_CODES.internal, data?.error?.message);
  }
  return data;
}

export const createShare = (body) => request('POST', '/shares', { body });
export const getShare = (shareId) => request('GET', `/shares/${shareId}`);
export const closeShare = (shareId, hostToken) =>
  request('DELETE', `/shares/${shareId}`, { hostToken });
export const recordTransfer = (shareId, hostToken, bytes) =>
  request('POST', `/shares/${shareId}/transfers`, { hostToken, body: { bytes } });
export const analyzeFiles = (shareId, hostToken, files, signal) =>
  request('POST', `/shares/${shareId}/ai/analyze`, { hostToken, body: { files }, signal });
export const saveAiResult = (shareId, hostToken, data) =>
  request('PUT', `/shares/${shareId}/ai/result`, { hostToken, body: { data } });
export const getAiResult = (shareId) => request('GET', `/shares/${shareId}/ai/result`);
export const getStats = () => request('GET', '/stats');
export const getHealth = (signal) => request('GET', '/health', { signal });
