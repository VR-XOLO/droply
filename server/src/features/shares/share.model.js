import { createHash, timingSafeEqual } from 'node:crypto';
import { ERROR_CODES, SHARE_STATUSES } from '@droply/shared';
import mongoose from 'mongoose';
import { AppError } from '../../platform/errors.js';

// Expired records stay for a day so an old link says "expired" instead of "not found".
const KEEP_AFTER_EXPIRY_SECONDS = 24 * 60 * 60;

const shareSchema = new mongoose.Schema(
  {
    shareId: { type: String, required: true, unique: true },
    hostTokenHash: { type: String, required: true, select: false },
    status: { type: String, enum: SHARE_STATUSES, default: 'waiting' },
    fileCount: { type: Number, required: true },
    totalBytes: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    // Encrypted by the sender with the link key, which the server never sees.
    aiResult: { type: String, select: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
shareSchema.index({ expiresAt: 1 }, { expireAfterSeconds: KEEP_AFTER_EXPIRY_SECONDS });

export const Share = mongoose.model('Share', shareSchema);

export function hashHostToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function assertOpen(share) {
  if (!share) {
    throw new AppError(404, ERROR_CODES.shareNotFound, 'This share does not exist.');
  }
  if (share.status === 'closed') {
    throw new AppError(410, ERROR_CODES.shareClosed, 'The sender has closed this share.');
  }
  if (share.expiresAt <= new Date()) {
    throw new AppError(410, ERROR_CODES.shareExpired, 'This share has expired.');
  }
}

/** Find a share that can still be used, or throw the reason it cannot. */
export async function findOpenShare(shareId) {
  const share = await Share.findOne({ shareId }).lean();
  assertOpen(share);
  return share;
}

/** The same, but only for the sender who holds the host token. */
export async function findOpenShareAsHost(shareId, hostToken) {
  const share = await Share.findOne({ shareId }).select('+hostTokenHash').lean();
  assertOpen(share);
  const matches = timingSafeEqual(
    Buffer.from(hashHostToken(hostToken), 'hex'),
    Buffer.from(share.hostTokenHash, 'hex'),
  );
  if (!matches) {
    throw new AppError(403, ERROR_CODES.hostTokenInvalid, 'You are not the sender of this share.');
  }
  return share;
}

export async function markShareClosed(shareId) {
  await Share.updateOne({ shareId }, { status: 'closed', $unset: { aiResult: 1 } });
}
