import { ERROR_CODES, EVENTS, LIMITS } from '@droply/shared';
import { AppError } from './errors.js';

/**
 * Tracks who is connected to each share. This lives in memory, so the API must
 * run as a single instance. A receiver's id is its socket id.
 */
export function createRooms(io) {
  const rooms = new Map(); // shareId -> { hostId, receivers, graceTimer }
  const members = new Map(); // socketId -> { shareId, role }

  function assertFree(socketId) {
    if (members.has(socketId)) {
      throw new AppError(
        409,
        ERROR_CODES.badRequest,
        'This connection already belongs to a share.',
      );
    }
  }

  return {
    membership: (socketId) => members.get(socketId),

    /** Attach the sender, replacing an older connection. Returns the waiting receiver ids. */
    attachHost(shareId, socketId) {
      assertFree(socketId);
      const room = rooms.get(shareId) ?? { hostId: null, receivers: new Set(), graceTimer: null };
      clearTimeout(room.graceTimer);

      const previousId = room.hostId;
      room.hostId = socketId;
      rooms.set(shareId, room);
      members.set(socketId, { shareId, role: 'host' });

      if (previousId) {
        members.delete(previousId);
        io.in(previousId).disconnectSockets(true);
      }
      return [...room.receivers];
    },

    addReceiver(shareId, socketId) {
      assertFree(socketId);
      const room = rooms.get(shareId);
      if (!room) {
        throw new AppError(
          409,
          ERROR_CODES.hostOffline,
          'The sender is not connected right now. Try again in a moment.',
        );
      }
      if (room.receivers.size >= LIMITS.maxReceivers) {
        throw new AppError(
          409,
          ERROR_CODES.shareFull,
          `This share already has ${LIMITS.maxReceivers} people connected.`,
        );
      }
      room.receivers.add(socketId);
      members.set(socketId, { shareId, role: 'receiver' });
    },

    /** Forget a disconnected socket. Returns what it was, if it belonged to a share. */
    remove(socketId) {
      const member = members.get(socketId);
      if (!member) return undefined;
      members.delete(socketId);
      const room = rooms.get(member.shareId);
      if (member.role === 'host') room.hostId = null;
      else room.receivers.delete(socketId);
      return member;
    },

    /** Run `onExpire` unless the sender comes back within `ms`. */
    startGrace(shareId, ms, onExpire) {
      const room = rooms.get(shareId);
      clearTimeout(room.graceTimer);
      room.graceTimer = setTimeout(onExpire, ms);
    },

    /** Returns false if the sender is not connected. */
    sendToHost(shareId, event, payload) {
      const hostId = rooms.get(shareId)?.hostId;
      if (!hostId) return false;
      io.to(hostId).emit(event, payload);
      return true;
    },

    /** Returns false if that receiver is not in this share. */
    sendToReceiver(shareId, receiverId, event, payload) {
      if (!rooms.get(shareId)?.receivers.has(receiverId)) return false;
      io.to(receiverId).emit(event, payload);
      return true;
    },

    sendToReceivers(shareId, event) {
      for (const receiverId of rooms.get(shareId)?.receivers ?? []) io.to(receiverId).emit(event);
    },

    /** Tell every receiver the share is over and forget it. */
    close(shareId) {
      const room = rooms.get(shareId);
      if (!room) return;
      clearTimeout(room.graceTimer);
      rooms.delete(shareId);
      if (room.hostId) members.delete(room.hostId);
      for (const receiverId of room.receivers) {
        members.delete(receiverId);
        io.to(receiverId).emit(EVENTS.shareClosed);
      }
    },
  };
}
