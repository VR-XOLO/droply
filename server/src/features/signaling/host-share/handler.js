import { EVENTS, hostSharePayloadSchema } from '@droply/shared';
import { onEvent } from '../../../platform/socket.js';
import { findOpenShareAsHost, Share } from '../../shares/share.model.js';

/** The sender attaches to a share, or reattaches after a dropped connection. */
export function registerHostShare(socket, { rooms }) {
  onEvent(socket, EVENTS.shareHost, hostSharePayloadSchema, async ({ shareId, hostToken }) => {
    await findOpenShareAsHost(shareId, hostToken);
    await Share.updateOne({ shareId, status: 'waiting' }, { status: 'active' });

    // The socket may have dropped during the queries. Attaching it now would never be undone.
    if (!socket.connected) return undefined;
    return { receiverIds: rooms.attachHost(shareId, socket.id) };
  });
}
