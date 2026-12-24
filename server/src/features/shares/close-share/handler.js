import { findOpenShareAsHost, markShareClosed } from '../share.model.js';

export async function closeShare({ shareId, hostToken }, { rooms }) {
  await findOpenShareAsHost(shareId, hostToken);
  await markShareClosed(shareId);
  rooms.close(shareId);
}
