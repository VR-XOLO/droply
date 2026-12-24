import { CLIENT_ERRORS, DroplyError, getHealth } from '@/lib/api';
import { createStore } from '@/lib/store';

const NOTICE_AFTER_MS = 3000;
const TRY_TIMEOUT_MS = 15_000;
const PAUSE_MS = 2000;
const GIVE_UP_AFTER_MS = 90_000;
// Free hosting puts the server to sleep after 15 quiet minutes.
const TRUST_MS = 5 * 60 * 1000;

/** `waking` is true once the server is taking noticeably long to answer. */
export const serverStatus = createStore({ waking: false });

let readyAt = -Infinity;
let current = null;

async function waitUntilReady() {
  const deadline = Date.now() + GIVE_UP_AFTER_MS;
  const notice = setTimeout(() => serverStatus.set({ waking: true }), NOTICE_AFTER_MS);
  try {
    while (navigator.onLine && Date.now() < deadline) {
      try {
        await getHealth(AbortSignal.timeout(TRY_TIMEOUT_MS));
        readyAt = Date.now();
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
    }
    throw new DroplyError(CLIENT_ERRORS.unreachable);
  } finally {
    clearTimeout(notice);
    serverStatus.set({ waking: false });
  }
}

/** Resolves once the server answers, waking it if needed. Throws if it never does. */
export function wakeServer() {
  if (Date.now() - readyAt < TRUST_MS) return Promise.resolve();
  current ??= waitUntilReady().finally(() => {
    current = null;
  });
  return current;
}
