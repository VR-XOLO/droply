import { EVENTS } from '@droply/shared';
import { findOpenShareAsHost, Share } from '../../shares/share.model.js';

export async function saveResult({ shareId, hostToken, data }, { rooms }) {
  await findOpenShareAsHost(shareId, hostToken);
  await Share.updateOne({ shareId, status: { $ne: 'closed' } }, { aiResult: data });
  // People who opened the link earlier fetch it now.
  rooms.sendToReceivers(shareId, EVENTS.shareDescribed);
}
