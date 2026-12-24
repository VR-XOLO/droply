import { registerHostShare } from './features/signaling/host-share/handler.js';
import { registerJoinShare } from './features/signaling/join-share/handler.js';
import { registerLeaveShare } from './features/signaling/leave-share/handler.js';
import { registerRelaySignal } from './features/signaling/relay-signal/handler.js';

export function registerSocketHandlers(io, deps) {
  io.on('connection', (socket) => {
    registerHostShare(socket, deps);
    registerJoinShare(socket, deps);
    registerRelaySignal(socket, deps);
    registerLeaveShare(socket, deps);
  });
}
