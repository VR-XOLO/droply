import { ERROR_CODES, EVENTS } from '@droply/shared';
import { sealDescription } from '@/features/ai/description';
import { suggest } from '@/features/ai/suggest';
import { closeShare, createShare, recordTransfer, saveAiResult } from '@/lib/api';
import { wakeServer } from '@/lib/server-status';
import { createSocket, emitRequest } from '@/lib/socket';
import { createStore } from '@/lib/store';
import { generateLinkKey } from '@/features/transfer/crypto';
import { createPeer } from '@/features/transfer/peer';
import { createSender } from '@/features/transfer/sender';

const RETRY_MS = 2000;

const SHARE_OVER = [
  ERROR_CODES.shareClosed,
  ERROR_CODES.shareExpired,
  ERROR_CODES.shareNotFound,
  ERROR_CODES.hostTokenInvalid,
];

/**
 * Owns one share from the sender's side: the server connection and one peer per receiver.
 * `files` is [{ id, path, file }].
 *
 * status: creating | live | reconnecting | ended | error
 * receiver status: connecting | connected | failed | left
 */
export function createShareController(files) {
  const store = createStore({
    status: 'creating',
    link: null,
    receivers: [],
    errorCode: null,
    aiAvailable: false,
  });
  const linkKey = generateLinkKey();
  const connections = new Map(); // receiverId -> { peer, sender, leftServer }
  let share = null;
  let socket = null;
  let stopped = false;
  let nextNumber = 1;

  function updateReceiver(id, patch) {
    store.set({
      receivers: store
        .get()
        .receivers.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    });
  }

  const findReceiver = (id) => store.get().receivers.find((entry) => entry.id === id);

  function disconnect(id) {
    const connection = connections.get(id);
    connections.delete(id);
    connection?.sender?.close();
    connection?.peer.close();
  }

  /** The person has gone. Keep them listed only if they took something. */
  function dropReceiver(id) {
    const receiver = findReceiver(id);
    disconnect(id);
    if (receiver?.transfer) updateReceiver(id, { status: 'left' });
    else store.set({ receivers: store.get().receivers.filter((entry) => entry.id !== id) });
  }

  /**
   * Files travel directly, so a healthy transfer outlives the receiver's server connection.
   * Someone lost on both routes has closed their tab. Waiting for WebRTC to be certain
   * could take half a minute.
   */
  function dropIfGone(id) {
    const connection = connections.get(id);
    if (connection?.leftServer && connection.peer.isInterrupted()) dropReceiver(id);
  }

  function connectTo(id) {
    disconnect(id);
    if (findReceiver(id)) updateReceiver(id, { status: 'connecting' });
    else {
      const receiver = { id, number: nextNumber++, status: 'connecting', transfer: null };
      store.set({ receivers: [...store.get().receivers, receiver] });
    }

    const connection = { peer: null, sender: null, leftServer: false };
    const isCurrent = () => connections.get(id) === connection;
    connections.set(id, connection);

    connection.peer = createPeer({
      role: 'sender',
      sendSignal: (signal) => emitRequest(socket, EVENTS.signal, { receiverId: id, signal }),
      onChannel(channel) {
        connection.sender = createSender({
          channel,
          linkKey,
          files,
          onReady() {
            connection.peer.confirm();
            if (isCurrent()) updateReceiver(id, { status: 'connected' });
          },
          onTransfer(transfer) {
            if (isCurrent()) updateReceiver(id, { transfer });
          },
          onFinished(bytes) {
            // Only feeds the anonymous totals, so a failure does not matter.
            recordTransfer(share.shareId, share.hostToken, bytes).catch(() => {});
          },
          onClose() {
            if (isCurrent()) dropReceiver(id);
          },
        });
      },
      onInterrupted: () => dropIfGone(id),
      onFailed() {
        if (!isCurrent()) return;
        const wasConnected = findReceiver(id)?.status === 'connected';
        if (wasConnected) dropReceiver(id);
        else {
          disconnect(id);
          updateReceiver(id, { status: 'failed' });
        }
      },
    });
  }

  function end(status, errorCode = null) {
    socket?.disconnect();
    for (const id of [...connections.keys()]) dropReceiver(id);
    store.set({ status, errorCode });
  }

  /** Runs on the first connection and again after every dropped one. */
  async function attach() {
    try {
      const { shareId, hostToken } = share;
      const { receiverIds } = await emitRequest(socket, EVENTS.shareHost, { shareId, hostToken });
      if (stopped) return;
      store.set({
        status: 'live',
        errorCode: null,
        link: `${window.location.origin}/s/${shareId}#${linkKey}`,
      });
      for (const id of receiverIds) if (!connections.has(id)) connectTo(id);
    } catch (error) {
      if (stopped) return;
      if (SHARE_OVER.includes(error.code)) end('ended', error.code);
      // Otherwise pause, then try the connection again from the start.
      else {
        socket.disconnect();
        setTimeout(() => !stopped && socket.connect(), RETRY_MS);
      }
    }
  }

  function openSocket() {
    socket = createSocket();
    socket.on('connect', attach);
    socket.on('disconnect', () => {
      if (!stopped && store.get().status === 'live') store.set({ status: 'reconnecting' });
    });
    socket.on(EVENTS.receiverJoined, ({ receiverId }) => connectTo(receiverId));
    socket.on(EVENTS.receiverLeft, ({ receiverId }) => {
      const status = findReceiver(receiverId)?.status;
      if (status === 'connecting' || status === 'failed') dropReceiver(receiverId);
      else if (connections.has(receiverId)) {
        connections.get(receiverId).leftServer = true;
        dropIfGone(receiverId);
      }
    });
    socket.on(EVENTS.signal, ({ receiverId, signal }) => {
      connections.get(receiverId)?.peer.handleSignal(signal);
    });
  }

  return {
    store,
    async start() {
      try {
        await wakeServer();
        if (stopped) return;
        share = await createShare({
          fileCount: files.length,
          totalBytes: files.reduce((total, { file }) => total + file.size, 0),
        });
        store.set({ aiAvailable: Boolean(share.aiAvailable) });
        if (stopped) closeShare(share.shareId, share.hostToken).catch(() => {});
        else openSocket();
      } catch (error) {
        if (!stopped) store.set({ status: 'error', errorCode: error.code });
      }
    },
    retry(id) {
      if (findReceiver(id)?.status === 'failed') connectTo(id);
    },
    /** Stop sending to one person. They stay connected and can ask again. */
    cancel: (id) => connections.get(id)?.sender?.cancel(),
    /** Ask Gemini about these files. This sends them to our server and to Google. */
    suggest: (chosen, signal) => suggest(share, chosen, signal),
    /** Show receivers a description. It is encrypted before it leaves the browser. */
    async describe(description) {
      const data = await sealDescription(linkKey, description);
      await saveAiResult(share.shareId, share.hostToken, data);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      // If this fails, the server closes the share itself once the socket is gone.
      if (share) closeShare(share.shareId, share.hostToken).catch(() => {});
      end('ended');
    },
  };
}
