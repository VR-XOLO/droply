import { io } from 'socket.io-client';
import { CLIENT_ERRORS, DroplyError } from '@/lib/api';
import { API_URL } from '@/lib/config';

const REPLY_TIMEOUT_MS = 10_000;

export function createSocket() {
  return io(API_URL, { forceNew: true });
}

/** Emit an event and return the server's answer, or throw its error. */
export async function emitRequest(socket, event, payload) {
  let reply;
  try {
    reply = await socket.timeout(REPLY_TIMEOUT_MS).emitWithAck(event, payload);
  } catch {
    throw new DroplyError(CLIENT_ERRORS.unreachable);
  }
  if (!reply.ok) throw new DroplyError(reply.error.code, reply.error.message);
  return reply.data;
}
