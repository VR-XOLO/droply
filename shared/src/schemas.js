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
  aiAvailable: z.boolean(),
});

export const publicShareSchema = z.object({
  shareId: shareIdSchema,
  status: z.enum(SHARE_STATUSES),
  fileCount: z.int().positive(),
  totalBytes: z.int().nonnegative(),
  expiresAt: z.iso.datetime(),
  hasAiResult: z.boolean(),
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

// Text of any kind, such as Markdown or source code, is sent as text/plain.
export const AI_FILE_TYPES = Object.freeze([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

const base64Schema = z
  .string()
  .min(1)
  .refine((data) => data.length % 4 === 0 && !/[^A-Za-z0-9+/=]/.test(data), 'Invalid base64');

// Every base64 character carries 6 bits. Padding makes this at most two bytes too high.
const decodedBytes = (data) => Math.floor((data.length * 3) / 4);

export const analyzeFilesSchema = z.object({
  files: z
    .array(
      z.object({
        name: z.string().min(1).max(255),
        type: z.enum(AI_FILE_TYPES),
        data: base64Schema,
      }),
    )
    .min(1)
    .max(LIMITS.aiMaxFiles)
    .refine(
      (files) =>
        files.reduce((total, { data }) => total + decodedBytes(data), 0) <=
        LIMITS.aiMaxBytes + 2 * files.length,
      'These files are too large together',
    ),
});

export const FINDING_KINDS = Object.freeze([
  'credentials',
  'personal',
  'financial',
  'health',
  'confidential',
]);

/** What the server returns to the sender. `index` is a file's position in the request. */
export const suggestionsSchema = z.object({
  title: z.string(),
  summary: z.string(),
  tags: z.array(z.string()),
  // Suggested names without their extension.
  names: z.array(z.object({ index: z.int().nonnegative(), name: z.string() })),
  findings: z.array(
    z.object({
      index: z.int().nonnegative(),
      kind: z.enum(FINDING_KINDS),
      note: z.string(),
    }),
  ),
});

// Encrypted in the sender's browser, so the server can only check its shape.
export const aiResultSchema = z.object({
  data: z
    .string()
    .max(LIMITS.aiMaxResultLength)
    .regex(/^[A-Za-z0-9_-]+$/, 'Must be base64url'),
});
