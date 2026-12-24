import { randomBytes } from 'node:crypto';
import { LIMITS } from '@droply/shared';
import { addToDailyStats } from '../../../platform/daily-stats.js';
import { logError } from '../../../platform/log.js';
import { hashHostToken, Share } from '../share.model.js';

export async function createShare({ fileCount, totalBytes }) {
  const shareId = randomBytes(16).toString('base64url');
  const hostToken = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + LIMITS.shareTtlMs);

  await Share.create({
    shareId,
    hostTokenHash: hashHostToken(hostToken),
    fileCount,
    totalBytes,
    expiresAt,
  });
  // Sharing must keep working even if counting does not.
  addToDailyStats({ sharesCreated: 1 }).catch((error) => {
    logError('Could not update stats', error);
  });
  return { shareId, hostToken, expiresAt: expiresAt.toISOString() };
}
