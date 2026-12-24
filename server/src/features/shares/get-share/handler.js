import { findOpenShare } from '../share.model.js';

export async function getShare(shareId) {
  const { status, fileCount, totalBytes, expiresAt } = await findOpenShare(shareId);
  return { shareId, status, fileCount, totalBytes, expiresAt: expiresAt.toISOString() };
}
