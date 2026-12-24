import { z } from 'zod';
import { LIMITS } from './limits.js';

// base64url without padding: 16 random bytes for the id, 32 for the token.
export const shareIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/, 'Invalid share id');
export const hostTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid host token');

export const SHARE_STATUSES = Object.freeze(['waiting', 'active', 'closed']);

// File names are deliberately absent: they never reach the server in v1.
export const createShareSchema = z.object({
  fileCount: z.int().positive().max(LIMITS.maxFiles),
  totalBytes: z.int().nonnegative(),
});

export const createdShareSchema = z.object({
  shareId: shareIdSchema,
  hostToken: hostTokenSchema,
  expiresAt: z.iso.datetime(),
});

export const publicShareSchema = z.object({
  shareId: shareIdSchema,
  status: z.enum(SHARE_STATUSES),
  fileCount: z.int().positive(),
  totalBytes: z.int().nonnegative(),
  expiresAt: z.iso.datetime(),
});

export const recordTransferSchema = z.object({ bytes: z.int().nonnegative() });

export const statsSchema = z.object({
  sharesCreated: z.int().nonnegative(),
  transfersCompleted: z.int().nonnegative(),
  bytesTransferred: z.int().nonnegative(),
});

export const hostSharePayloadSchema = z.object({
  shareId: shareIdSchema,
  hostToken: hostTokenSchema,
});

export const joinSharePayloadSchema = z.object({ shareId: shareIdSchema });

const descriptionSchema = z.object({
  type: z.enum(['offer', 'answer']),
  sdp: z.string().min(1).max(LIMITS.maxSdpLength),
});

const candidateSchema = z.object({
  // An empty string is valid: it marks the end of a candidate generation.
  candidate: z.string().max(LIMITS.maxCandidateLength),
  sdpMid: z.string().max(64).nullish(),
  sdpMLineIndex: z.int().nonnegative().nullish(),
  usernameFragment: z.string().max(256).nullish(),
});

const signalSchema = z.union([
  z.strictObject({ description: descriptionSchema }),
  z.strictObject({ candidate: candidateSchema }),
]);

export const receiverIdSchema = z.string().min(1).max(64);

// The sender says which receiver a signal is for. A receiver only ever talks to the sender.
export const hostSignalPayloadSchema = z.object({
  receiverId: receiverIdSchema,
  signal: signalSchema,
});
export const receiverSignalPayloadSchema = z.object({ signal: signalSchema });
