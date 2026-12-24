import { Server } from 'socket.io';
import { describeError, parseOrThrow } from './errors.js';
import { logError } from './log.js';
import { createConnectionLimiter, createEventLimiter } from './rate-limit.js';

export function createSocketServer({ clientOrigins, trustedProxies }) {
  const connections = createConnectionLimiter({ trustedProxies });

  /** Browsers do not apply CORS to WebSockets, so the origin is checked here too. */
  function isAllowed(req) {
    const { origin } = req.headers;
    if (origin && !clientOrigins.includes(origin)) return false;
    return connections.allow(req);
  }

  const io = new Server({
    cors: { origin: clientOrigins },
    serveClient: false,
    // Room for the largest allowed connection description, and little more.
    maxHttpBufferSize: 128 * 1024,
    // A refused browser keeps trying, more and more slowly.
    async allowRequest(req, callback) {
      try {
        callback(null, await isAllowed(req));
      } catch (error) {
        logError('Could not check a connection', error);
        callback(null, false);
      }
    },
  });
  io.on('connection', (socket) => {
    connections.track(socket.request, socket.conn);
    socket.data.countEvent = createEventLimiter();
  });
  return io;
}

/**
 * Listen for an event, validate its payload and answer through the client's
 * acknowledgement: { ok: true, data } or { ok: false, error }.
 * `schema` may be a function, for payloads that depend on who is sending.
 */
export function onEvent(socket, event, schema, handler) {
  socket.on(event, async (...args) => {
    const reply = typeof args.at(-1) === 'function' ? args.pop() : () => {};
    try {
      socket.data.countEvent();
      const activeSchema = typeof schema === 'function' ? schema() : schema;
      const data = await handler(parseOrThrow(activeSchema, args[0]));
      reply({ ok: true, data: data ?? null });
    } catch (error) {
      reply({ ok: false, error: describeError(error).body });
    }
  });
}
