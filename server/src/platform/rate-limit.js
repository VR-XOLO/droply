import { ERROR_CODES } from '@droply/shared';
import { ipKeyGenerator, MemoryStore, rateLimit } from 'express-rate-limit';
import proxyAddr from 'proxy-addr';
import { AppError } from './errors.js';

const MINUTE = 60 * 1000;

// Counts are kept in memory, per IP address. An office can share one address, so
// these leave plenty of room for normal use.
const HTTP_LIMITS = {
  api: { limit: 300, windowMs: MINUTE },
  createShare: { limit: 30, windowMs: 10 * MINUTE },
  recordTransfer: { limit: 120, windowMs: 10 * MINUTE },
  analyzeFiles: { limit: 10, windowMs: 10 * MINUTE },
  saveResult: { limit: 30, windowMs: 10 * MINUTE },
};
const SOCKET_CONNECTIONS = { limit: 120, windowMs: MINUTE };
const MAX_OPEN_SOCKETS = 60;
const SOCKET_EVENTS = { limit: 300, windowMs: 10 * 1000 };

function tooManyRequests() {
  return new AppError(
    429,
    ERROR_CODES.rateLimited,
    'Too many requests. Wait a few minutes, then try again.',
  );
}

/** Express middleware for one of the HTTP_LIMITS. */
export function limitRequests(name) {
  return rateLimit({
    ...HTTP_LIMITS[name],
    identifier: name,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => next(tooManyRequests()),
  });
}

/**
 * Decides which new socket connections to accept. `allow` counts attempts per IP address
 * and `track` counts the ones still open.
 */
export function createConnectionLimiter({ trustedProxies }) {
  const attempts = new MemoryStore();
  attempts.init(SOCKET_CONNECTIONS);
  const open = new Map(); // key -> number of open connections
  const keys = new WeakMap(); // request -> key, as the address is gone once it disconnects

  const keyOf = (req) => ipKeyGenerator(proxyAddr(req, (address, hop) => hop < trustedProxies));

  return {
    async allow(req) {
      const key = keyOf(req);
      keys.set(req, key);
      const { totalHits } = await attempts.increment(key);
      return totalHits <= SOCKET_CONNECTIONS.limit && (open.get(key) ?? 0) < MAX_OPEN_SOCKETS;
    },
    track(req, connection) {
      const key = keys.get(req);
      open.set(key, (open.get(key) ?? 0) + 1);
      connection.once('close', () => {
        const left = open.get(key) - 1;
        if (left > 0) open.set(key, left);
        else open.delete(key);
      });
    },
  };
}

/** Throws once a single socket sends events faster than any real transfer needs. */
export function createEventLimiter() {
  let count = 0;
  let resetAt = 0;
  return () => {
    const now = Date.now();
    if (now >= resetAt) {
      count = 0;
      resetAt = now + SOCKET_EVENTS.windowMs;
    }
    count += 1;
    if (count > SOCKET_EVENTS.limit) throw tooManyRequests();
  };
}
