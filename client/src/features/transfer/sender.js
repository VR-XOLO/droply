import { LIMITS } from '@droply/shared';
import { createSHA256 } from 'hash-wasm';
import { createManifestMessages, receiverMessageSchema } from './messages';
import { createBatch } from './progress';
import { createSecureChannel, MAX_PAYLOAD_BYTES } from './secure-channel';

const READ_BYTES = MAX_PAYLOAD_BYTES * 32;
// How far the sender may run ahead of what the receiver has actually saved.
const WINDOW_BYTES = 16 * 1024 * 1024;

const RESULTS = { cancel: 'cancelled', 'file-ok': 'done', 'file-failed': 'failed' };

/**
 * Serves files to one receiver, one at a time, in the order they ask for them.
 * `files` is [{ id, path, file }]. `onTransfer` receives combined progress for everything they
 * asked for. `onFinished(bytes)` runs when that is over and at least one file arrived.
 */
export function createSender({
  channel,
  linkKey,
  files,
  onReady,
  onTransfer,
  onFinished,
  onClose,
}) {
  const filesById = new Map(files.map((entry) => [entry.id, entry]));
  const queue = [];
  let current = null;
  let closed = false;
  let batch = createBatch();

  const secure = createSecureChannel({
    channel,
    linkKey,
    role: 'sender',
    handlers: {
      onReady() {
        const list = files.map(({ id, path, file }) => ({
          id,
          path,
          size: file.size,
          type: file.type,
        }));
        for (const message of createManifestMessages(list)) secure.sendControl(message);
        onReady();
      },
      onControl: (message) => handleMessage(receiverMessageSchema.parse(message)),
      onChunk() {
        throw new Error('A receiver never sends file data');
      },
      onClose(error) {
        closed = true;
        settleAll('failed');
        onClose(error);
      },
    },
  });

  function report(transfer) {
    onTransfer({ ...batch.read(), currentPath: transfer.path });
  }

  /** One file is over, whatever the reason. */
  function settle(transfer, status) {
    if (transfer.stopped) return;
    transfer.stopped = true;
    if (batch.settle(transfer.file.size, status, { wasCurrent: transfer === current }))
      report(transfer);
    transfer.wake();
    const { active, doneCount, doneBytes } = batch.read();
    if (!active && doneCount > 0) onFinished(doneBytes);
  }

  function settleAll(status) {
    const waiting = queue.splice(0);
    for (const transfer of waiting) settle(transfer, status);
    if (current) settle(current, status);
  }

  function handleMessage(message) {
    if (message.type === 'request') {
      const entry = filesById.get(message.fileId);
      if (!entry || queue.length >= LIMITS.maxFiles) throw new Error('Unexpected request');
      if (!batch.isActive()) batch = createBatch();
      batch.add(entry.file.size);
      queue.push({
        id: message.transferId,
        path: entry.path,
        file: entry.file,
        acked: 0,
        stopped: false,
        wake: () => {},
      });
      runQueue();
      return;
    }

    if (message.type === 'cancel') {
      const waiting = queue.findIndex(({ id }) => id === message.transferId);
      if (waiting >= 0) {
        settle(queue.splice(waiting, 1)[0], 'cancelled');
        return;
      }
    }
    if (current?.id !== message.transferId || current.stopped) return;

    if (message.type === 'ack') {
      current.acked = message.bytes;
      if (batch.record(message.bytes)) report(current);
      current.wake();
    } else settle(current, RESULTS[message.type]);
  }

  async function runQueue() {
    if (current) return;
    while (queue.length > 0 && !closed) {
      current = queue.shift();
      try {
        await sendFile(current);
      } catch {
        // Either the connection closed, which onClose reports, or the file is unreadable.
        if (!closed && !current.stopped) {
          secure.sendControl({ type: 'file-error', transferId: current.id });
          settle(current, 'failed');
        }
      }
      current = null;
    }
  }

  function waitUntil(transfer, condition) {
    if (transfer.stopped || condition()) return undefined;
    return new Promise((resolve) => {
      transfer.wake = () => {
        if (transfer.stopped || condition()) resolve();
      };
    });
  }

  async function sendFile(transfer) {
    const { file, id } = transfer;
    report(transfer);
    const hasher = await createSHA256();
    await secure.sendControl({ type: 'file-start', transferId: id });

    let sent = 0;
    while (sent < file.size) {
      await waitUntil(transfer, () => sent - transfer.acked < WINDOW_BYTES);
      if (transfer.stopped) return;
      const block = new Uint8Array(await file.slice(sent, sent + READ_BYTES).arrayBuffer());
      if (block.length === 0) throw new Error('The file is shorter than expected');
      hasher.update(block);
      for (let start = 0; start < block.length; start += MAX_PAYLOAD_BYTES) {
        if (transfer.stopped) return;
        await secure.sendChunk(block.subarray(start, start + MAX_PAYLOAD_BYTES));
      }
      sent += block.length;
    }
    if (transfer.stopped) return;

    await secure.sendControl({ type: 'file-end', transferId: id, sha256: hasher.digest() });
    await waitUntil(transfer, () => false);
  }

  return {
    /** Stop everything this person is downloading. They stay connected. */
    cancel() {
      for (const transfer of [...queue, current]) {
        if (transfer && !transfer.stopped) {
          secure.sendControl({ type: 'cancel', transferId: transfer.id });
        }
      }
      settleAll('cancelled');
    },
    close: () => secure.close(),
  };
}
