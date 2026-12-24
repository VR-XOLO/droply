import {
  ERROR_CODES,
  EVENTS,
  hostSignalPayloadSchema,
  receiverSignalPayloadSchema,
} from '@droply/shared';
import { AppError } from '../../../platform/errors.js';
import { onEvent } from '../../../platform/socket.js';

/** Pass WebRTC connection details between a sender and one receiver of the same share. */
export function registerRelaySignal(socket, { rooms }) {
  function requireMembership() {
    const member = rooms.membership(socket.id);
    if (!member) {
      throw new AppError(403, ERROR_CODES.notInShare, 'Join a share before sending signals.');
    }
    return member;
  }

  const schemaForRole = () =>
    requireMembership().role === 'host' ? hostSignalPayloadSchema : receiverSignalPayloadSchema;

  onEvent(socket, EVENTS.signal, schemaForRole, ({ receiverId, signal }) => {
    const { shareId, role } = requireMembership();

    if (role === 'host') {
      if (!rooms.sendToReceiver(shareId, receiverId, EVENTS.signal, { signal })) {
        throw new AppError(404, ERROR_CODES.receiverNotFound, 'That receiver is not connected.');
      }
      return;
    }
    if (!rooms.sendToHost(shareId, EVENTS.signal, { receiverId: socket.id, signal })) {
      throw new AppError(409, ERROR_CODES.hostOffline, 'The sender is reconnecting.');
    }
  });
}
