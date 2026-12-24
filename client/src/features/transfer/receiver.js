import { LIMITS } from '@droply/shared';
import { createSHA256 } from 'hash-wasm';
import { senderMessageSchema } from './messages';
import { cleanPaths } from './paths';
import { createBatch, createProgress } from './progress';
import { createSecureChannel } from './secure-channel';

const ACK_EVERY_BYTES = 1024 * 1024;

/** Why a download failed or was cancelled, when it was not this person's choice. */
export const DOWNLOAD_REASONS = Object.freeze({
  integrity: 'integrity',
  save: 'save',
  unreadable: 'unreadable',
  sender: 'sender',
  connection: 'connection',
});

/**
 * Asks one sender for files and checks and saves what arrives.
 * `onDownload(fileId, state)` reports one file and `onBatch(state)` all of them together.
 *
 * download status: waiting | receiving | saving | done | failed | cancelled
 */
export function createReceiver({
  channel,
  linkKey,
  onReady,
  onFiles,
  onDownload,
  onBatch,
  onClose,
}) {
  const files = new Map();
  const downloads = new Map(); // transferId -> download
  let nextTransferId = 0;
  let current = null;
  let batch = createBatch();
  let closed = false;

  const secure = createSecureChannel({
    channel,
    linkKey,
    role: 'receiver',
    handlers: {
      onReady,
      onControl: (message) => handleMessage(senderMessageSchema.parse(message)),
      onChunk: handleChunk,
      onClose(error) {
        closed = true;
        for (const download of [...downloads.values()]) {
          end(download, 'failed', DOWNLOAD_REASONS.connection);
        }
        onClose(error);
      },
    },
  });

  function report(download, status, reason = null) {
    onDownload(download.file.id, { status, reason, ...download.progress.read() });
    onBatch(batch.read());
  }

  function end(download, status, reason) {
    if (!downloads.delete(download.id)) return;
    const wasCurrent = current === download;
    if (wasCurrent) current = null;
    if (status !== 'done') download.sink.abort().catch(() => {});
    batch.settle(download.file.size, status, { wasCurrent });
    report(download, status, reason);
  }

  function rejectFile(download, reason) {
    if (!downloads.has(download.id)) return;
    secure.sendControl({ type: 'file-failed', transferId: download.id });
    end(download, 'failed', reason);
  }

  async function handleMessage(message) {
    if (message.type === 'manifest') {
      for (const file of message.files) files.set(file.id, file);
      if (files.size > LIMITS.maxFiles) throw new Error('Too many files');
      if (message.done) {
        const list = cleanPaths([...files.values()]);
        for (const file of list) files.set(file.id, file);
        onFiles(list);
      }
      return;
    }

    // A cancelled download is already forgotten, so its late messages are ignored.
    const download = downloads.get(message.transferId);
    if (!download) return;

    if (message.type === 'file-start') await startFile(download);
    else if (message.type === 'file-end') await finishFile(download, message.sha256);
    else if (message.type === 'cancel') end(download, 'cancelled', DOWNLOAD_REASONS.sender);
    else end(download, 'failed', DOWNLOAD_REASONS.unreadable);
  }

  async function startFile(download) {
    current = download;
    report(download, 'receiving');
    try {
      download.hasher = await createSHA256();
      await download.sink.open();
    } catch {
      rejectFile(download, DOWNLOAD_REASONS.save);
    }
  }

  async function finishFile(download, sha256) {
    const intact = download.received === download.file.size && download.hasher?.digest() === sha256;
    if (!intact) {
      rejectFile(download, DOWNLOAD_REASONS.integrity);
      return;
    }
    // Large files can take a while here, because the browser checks them before finishing.
    report(download, 'saving');
    try {
      await download.sink.close();
    } catch {
      rejectFile(download, DOWNLOAD_REASONS.save);
      return;
    }
    // It may have been cancelled while the last part was being saved.
    if (!downloads.has(download.id)) return;
    secure.sendControl({ type: 'file-ok', transferId: download.id });
    end(download, 'done');
  }

  async function handleChunk(bytes) {
    const download = current;
    if (!download) return;
    if (download.received + bytes.length > download.file.size) {
      rejectFile(download, DOWNLOAD_REASONS.integrity);
      return;
    }
    download.hasher.update(bytes);
    try {
      await download.sink.write(bytes);
    } catch {
      rejectFile(download, DOWNLOAD_REASONS.save);
      return;
    }
    if (current !== download) return;

    download.received += bytes.length;
    if (
      download.received - download.acked >= ACK_EVERY_BYTES ||
      download.received === download.file.size
    ) {
      download.acked = download.received;
      secure.sendControl({ type: 'ack', transferId: download.id, bytes: download.received });
    }
    batch.record(download.received);
    if (download.progress.record(download.received)) report(download, 'receiving');
  }

  function cancel(download) {
    secure.sendControl({ type: 'cancel', transferId: download.id });
    end(download, 'cancelled');
  }

  return {
    /** Ask for files. `requests` is [{ fileId, sink }]. */
    download(requests) {
      for (const { fileId, sink } of requests) {
        const file = files.get(fileId);
        if (closed || !file) {
          sink.abort().catch(() => {});
          continue;
        }
        if (!batch.isActive()) batch = createBatch();
        batch.add(file.size);
        const download = {
          id: nextTransferId++,
          file,
          sink,
          progress: createProgress(file.size),
          hasher: null,
          received: 0,
          acked: 0,
        };
        downloads.set(download.id, download);
        report(download, 'waiting');
        secure.sendControl({ type: 'request', transferId: download.id, fileId });
      }
    },
    cancel(fileId) {
      const download = [...downloads.values()].find(({ file }) => file.id === fileId);
      if (download) cancel(download);
    },
    cancelAll() {
      for (const download of [...downloads.values()]) cancel(download);
    },
    close: () => secure.close(),
  };
}
