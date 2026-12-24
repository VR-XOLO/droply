import { EVENTS, LIMITS } from '@droply/shared';
import { logError } from '../../../platform/log.js';
import { markShareClosed } from '../../shares/share.model.js';

export function registerLeaveShare(socket, { rooms }) {
  socket.on('disconnect', () => {
    const member = rooms.remove(socket.id);
    if (!member) return;
    const { shareId, role } = member;

    if (role === 'receiver') {
      rooms.sendToHost(shareId, EVENTS.receiverLeft, { receiverId: socket.id });
      return;
    }

    rooms.startGrace(shareId, LIMITS.hostGraceMs, () => {
      rooms.close(shareId);
      markShareClosed(shareId).catch((error) => {
        logError('Could not mark a share as closed', error);
      });
    });
  });
}
