import { ERROR_CODES, LIMITS } from '@droply/shared';
import { CLIENT_ERRORS } from '@/lib/api';

const INCOMPLETE = {
  title: 'This link isn’t complete',
  text: 'Part of it may be missing or changed. Ask the sender to copy the whole link and send it again.',
};

const MESSAGES = {
  [ERROR_CODES.validation]: INCOMPLETE,
  [CLIENT_ERRORS.badKey]: INCOMPLETE,
  [ERROR_CODES.shareNotFound]: {
    title: 'We can’t find this share',
    text: 'The link may be mistyped or very old. Ask the sender for a new one.',
  },
  [ERROR_CODES.shareExpired]: {
    title: 'This link has expired',
    text: 'Ask the sender to share the files again.',
  },
  [ERROR_CODES.shareClosed]: {
    title: 'The sender stopped sharing',
    text: 'Ask them to share the files again if you still need them.',
  },
  [ERROR_CODES.shareFull]: {
    title: 'This share is full',
    text: `${LIMITS.maxReceivers} people are already connected. Try again when someone has finished.`,
    canRetry: true,
  },
  [ERROR_CODES.hostOffline]: {
    title: 'The sender isn’t connected',
    text: 'They need to keep their Droply tab open. Check with them, then try again.',
    canRetry: true,
  },
  [ERROR_CODES.rateLimited]: {
    title: 'Too many tries',
    text: 'There have been a lot of requests from your network. Wait a few minutes, then try again.',
    canRetry: true,
  },
  [CLIENT_ERRORS.unreachable]: {
    title: 'We can’t reach Droply',
    text: 'Check your internet connection, then try again.',
    canRetry: true,
  },
  [CLIENT_ERRORS.disconnected]: {
    title: 'The connection was lost',
    text: 'The sender may have closed their tab, or one of you went offline.',
    canRetry: true,
  },
};

const FALLBACK = {
  title: 'Something went wrong',
  text: 'The connection had to be stopped. Try again.',
  canRetry: true,
};

export function describeProblem(code) {
  return MESSAGES[code] ?? FALLBACK;
}
