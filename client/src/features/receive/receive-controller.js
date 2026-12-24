import { ERROR_CODES, EVENTS, LIMITS } from '@droply/shared';
import { applyNames, openDescription } from '@/features/ai/description';
import { CLIENT_ERRORS, getAiResult, getShare } from '@/lib/api';
import { wakeServer } from '@/lib/server-status';
import { createSocket, emitRequest } from '@/lib/socket';
import { createStore } from '@/lib/store';
import { createPeer } from '@/features/transfer/peer';
import { createReceiver, DOWNLOAD_REASONS } from '@/features/transfer/receiver';
import { chooseSinks } from '@/features/receive/saving';

export const ACTIVE_STATUSES = ['waiting', 'receiving', 'saving'];

const UPDATE_EVERY_MS = 100;

/**
 * Owns the receiver's side of one share.
 *
 * status: connecting | waiting (the sender is reconnecting) | connected | stopped
 * When stopped, `errorCode` says why.
 */
export function createReceiveController({ shareId, linkKey }) {
  const initial = {
    status: 'connecting',
    errorCode: null,
    share: null,
    description: null, // written with AI and approved by the sender
    files: [],
    downloads: {}, // file id -> state
    batch: null, // everything being downloaded, added up
    zipStatus: null, // building | saved | failed
  };
  const store = createStore(initial);
  let attempt = null; // everything that belongs to the current try
  let choosing = false;
  let originalFiles = [];
  let pending = {};
  let flushTimer = null;

  /** Many small files finish quickly, so changes are collected and shown together. */
  function updateSoon({ downloads, ...rest }) {
    pending = { ...pending, ...rest, downloads: Object.assign(pending.downloads ?? {}, downloads) };
    flushTimer ??= setTimeout(() => {
      const next = pending;
      pending = {};
      flushTimer = null;
      store.set({ ...next, downloads: { ...store.get().downloads, ...next.downloads } });
    }, UPDATE_EVERY_MS);
  }

  function isOver(current) {
    return attempt !== current;
  }

  function teardown() {
    const old = attempt;
    attempt = null;
    if (!old) return;
    clearTimeout(old.offerTimer);
    old.socket?.disconnect();
    old.receiver?.close();
    old.peer?.close();
  }

  function stop(errorCode) {
    teardown();
    store.set({ status: 'stopped', errorCode });
  }

  /**
   * No direct route was found. The server connection stays open, so the sender also
   * notices the failure and either side can try again.
   */
  function failConnection(current) {
    clearTimeout(current.offerTimer);
    const { receiver, peer } = current;
    current.receiver = null;
    current.peer = null;
    receiver?.close();
    peer?.close();
    store.set({ status: 'stopped', errorCode: CLIENT_ERRORS.connectionFailed });
  }

  /** An extra: if it is missing or cannot be read, the files still work. */
  async function loadDescription(current) {
    try {
      const { data } = await getAiResult(shareId);
      const description = await openDescription(linkKey, data);
      if (isOver(current)) return;
      store.set({ description, files: applyNames(originalFiles, description) });
    } catch {
      // Keep whatever is already shown.
    }
  }

  function acceptOffer(current) {
    clearTimeout(current.offerTimer);
    current.receiver = null;
    current.peer?.close();
    let receiver = null;
    const isCurrent = () => !isOver(current) && current.receiver === receiver;

    current.peer = createPeer({
      role: 'receiver',
      sendSignal: (signal) => emitRequest(current.socket, EVENTS.signal, { signal }),
      onChannel(channel) {
        receiver = createReceiver({
          channel,
          linkKey,
          onReady: () => {},
          onFiles(files) {
            if (!isCurrent()) return;
            // The file list decrypted correctly, so the key is right and the link works.
            current.live = true;
            current.peer.confirm();
            originalFiles = files;
            store.set({
              status: 'connected',
              files: applyNames(files, store.get().description),
            });
          },
          onDownload(fileId, download) {
            updateSoon({ downloads: { [fileId]: download } });
          },
          onBatch: (batch) => updateSoon({ batch }),
          onClose(error) {
            if (isCurrent()) stop(error?.code ?? CLIENT_ERRORS.disconnected);
          },
        });
        current.receiver = receiver;
      },
      onFailed() {
        if (!isCurrent()) return;
        if (current.live) stop(CLIENT_ERRORS.disconnected);
        else failConnection(current);
      },
    });
  }

  async function join(current) {
    // After a brief server hiccup, a direct connection that still works is left alone.
    if (current.live) return;
    try {
      const { hostConnected } = await emitRequest(current.socket, EVENTS.shareJoin, { shareId });
      if (isOver(current) || current.peer) return;
      if (!hostConnected) store.set({ status: 'waiting' });
      else {
        current.offerTimer = setTimeout(() => failConnection(current), LIMITS.connectTimeoutMs);
      }
    } catch (error) {
      if (!isOver(current)) stop(error.code);
    }
  }

  async function start() {
    teardown();
    const current = { socket: null, peer: null, receiver: null, offerTimer: null, live: false };
    attempt = current;
    store.set({ status: 'connecting', errorCode: null });

    try {
      await wakeServer();
      if (isOver(current)) return;
      const share = await getShare(shareId);
      if (isOver(current)) return;
      store.set({ share });
      if (share.hasAiResult) loadDescription(current);
    } catch (error) {
      if (!isOver(current)) stop(error.code);
      return;
    }

    const socket = createSocket();
    current.socket = socket;
    socket.on('connect', () => join(current));
    socket.on('connect_error', () => {
      if (!isOver(current) && !current.live) stop(CLIENT_ERRORS.unreachable);
    });
    socket.on(EVENTS.signal, ({ signal }) => {
      if (isOver(current)) return;
      if (signal.description?.type === 'offer' && !current.live) {
        store.set({ status: 'connecting', errorCode: null });
        acceptOffer(current);
      }
      current.peer?.handleSignal(signal);
    });
    socket.on(EVENTS.shareDescribed, () => {
      if (!isOver(current)) loadDescription(current);
    });
    socket.on(EVENTS.shareClosed, () => {
      // If we are connected directly, that connection closing tells us when it is really over.
      if (!isOver(current) && !current.live) stop(ERROR_CODES.shareClosed);
    });
  }

  /**
   * Call this straight from a click: browsers only show the save window after one.
   * One file is saved on its own. Several are saved to a folder, or as a ZIP.
   */
  async function download(fileIds) {
    if (choosing) return;
    const wanted = new Set(fileIds);
    const { files, downloads } = store.get();
    const chosen = files.filter(
      ({ id }) => wanted.has(id) && !ACTIVE_STATUSES.includes(downloads[id]?.status),
    );
    if (chosen.length === 0) return;

    choosing = true;
    try {
      const sinks = await chooseSinks(chosen, (zipStatus) => store.set({ zipStatus }));
      if (!sinks) return; // they closed the save window
      store.set({ zipStatus: null });
      const requests = chosen.map(({ id }, index) => ({ fileId: id, sink: sinks[index] }));
      const receiver = attempt?.receiver;
      if (receiver) receiver.download(requests);
      // The connection was lost while they were choosing where to save.
      else for (const { sink } of requests) sink.abort().catch(() => {});
    } catch {
      const failed = { status: 'failed', reason: DOWNLOAD_REASONS.save };
      updateSoon({ downloads: Object.fromEntries(chosen.map(({ id }) => [id, failed])) });
    } finally {
      choosing = false;
    }
  }

  return {
    store,
    start,
    stop: teardown,
    download,
    cancel: (fileId) => attempt?.receiver?.cancel(fileId),
    cancelAll: () => attempt?.receiver?.cancelAll(),
  };
}
