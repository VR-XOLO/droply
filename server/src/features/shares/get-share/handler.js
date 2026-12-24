import { findOpenShare, Share } from '../share.model.js';

export async function getShare(shareId) {
  const { status, fileCount, totalBytes, expiresAt } = await findOpenShare(shareId);
  const hasAiResult = Boolean(await Share.exists({ shareId, aiResult: { $exists: true } }));
  return {
    shareId,
    status,
    fileCount,
    totalBytes,
    expiresAt: expiresAt.toISOString(),
    hasAiResult,
  };
}
