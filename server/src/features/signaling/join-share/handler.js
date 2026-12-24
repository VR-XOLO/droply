import { EVENTS, joinSharePayloadSchema } from '@droply/shared';
import { onEvent } from '../../../platform/socket.js';
import { findOpenShare } from '../../shares/share.model.js';

export function registerJoinShare(socket, { rooms }) {
  onEvent(socket, EVENTS.shareJoin, joinSharePayloadSchema, async ({ shareId }) => {
    await findOpenShare(shareId);

    // The socket may have dropped during the query. Adding it now would use up a place.
    if (!socket.connected) return undefined;
    rooms.addReceiver(shareId, socket.id);

    // If the sender is reconnecting, they get this id when they reattach.
    const hostConnected = rooms.sendToHost(shareId, EVENTS.receiverJoined, {
      receiverId: socket.id,
    });
    return { hostConnected };
  });
}
