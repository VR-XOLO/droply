import { addToDailyStats } from '../../../platform/daily-stats.js';
import { findOpenShareAsHost } from '../../shares/share.model.js';

export async function recordTransfer({ shareId, hostToken, bytes }) {
  const share = await findOpenShareAsHost(shareId, hostToken);
  await addToDailyStats({
    transfersCompleted: 1,
    // The size comes from the sender's browser, so never trust more than the share holds.
    bytesTransferred: Math.min(bytes, share.totalBytes),
  });
}
