import { LIMITS } from '@droply/shared';
import { z } from 'zod';
import { isRelativePath } from './paths';
import { MAX_PAYLOAD_BYTES } from './secure-channel';

const transferId = z.int().nonnegative();

const manifestFileSchema = z.object({
  id: z.int().nonnegative(),
  // Includes the file name, for example "photos/2024/a.jpg".
  path: z.string().min(1).max(4096).refine(isRelativePath),
  size: z.int().nonnegative(),
  type: z.string().max(255),
});

// The other person holds the link but is still untrusted, so their messages are checked.
export const senderMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('manifest'),
    files: z.array(manifestFileSchema).max(LIMITS.maxFiles),
    done: z.boolean(),
  }),
  z.object({ type: z.literal('file-start'), transferId }),
  z.object({
    type: z.literal('file-end'),
    transferId,
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({ type: z.literal('cancel'), transferId }),
  z.object({ type: z.literal('file-error'), transferId }),
]);

export const receiverMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('request'), transferId, fileId: z.int().nonnegative() }),
  z.object({ type: z.literal('ack'), transferId, bytes: z.int().nonnegative() }),
  z.object({ type: z.literal('cancel'), transferId }),
  z.object({ type: z.literal('file-ok'), transferId }),
  z.object({ type: z.literal('file-failed'), transferId }),
]);

/** Split a long file list so that every message fits in one frame. */
export function createManifestMessages(files) {
  const encoder = new TextEncoder();
  const budget = MAX_PAYLOAD_BYTES - 1024;
  const messages = [];
  let batch = [];
  let used = 0;
  for (const file of files) {
    const length = encoder.encode(JSON.stringify(file)).length + 1;
    if (used + length > budget) {
      messages.push({ type: 'manifest', files: batch, done: false });
      batch = [];
      used = 0;
    }
    batch.push(file);
    used += length;
  }
  messages.push({ type: 'manifest', files: batch, done: true });
  return messages;
}
