import { LIMITS } from '@droply/shared';
import { ICE_SERVERS } from '@/lib/config';

/**
 * One WebRTC connection between a sender and a receiver. The sender makes the offer.
 * `onChannel` receives the data channel, which may not be open yet.
 * `onFailed` runs once if no direct connection is made in time, or if it is lost.
 * `onInterrupted` runs when data stops getting through, which may only be for a moment.
 * Call `confirm` once the connection is usable, to stop the timer.
 */
export function createPeer({ role, sendSignal, onChannel, onFailed, onInterrupted }) {
  const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  const earlyCandidates = [];
  let closed = false;
  let work = Promise.resolve();

  const timer = setTimeout(fail, LIMITS.connectTimeoutMs);

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    connection.close();
  }

  function fail() {
    if (closed) return;
    close();
    onFailed();
  }

  async function sendDescription() {
    await connection.setLocalDescription();
    const { type, sdp } = connection.localDescription;
    await sendSignal({ description: { type, sdp } });
  }

  // Signals are handled in order. If one goes wrong, the timer reports the failure.
  function enqueue(task) {
    work = work
      .then(() => (closed ? undefined : task()))
      .catch((error) => console.warn('Connection setup problem:', error));
  }

  connection.onicecandidate = ({ candidate }) => {
    if (candidate) sendSignal({ candidate: candidate.toJSON() }).catch(() => {});
  };
  connection.onconnectionstatechange = () => {
    if (connection.connectionState === 'failed') fail();
    if (connection.connectionState === 'disconnected') onInterrupted?.();
  };

  if (role === 'sender') {
    onChannel(connection.createDataChannel('droply'));
    enqueue(sendDescription);
  } else {
    connection.ondatachannel = ({ channel }) => onChannel(channel);
  }

  return {
    handleSignal({ description, candidate }) {
      enqueue(async () => {
        if (description) {
          await connection.setRemoteDescription(description);
          for (const early of earlyCandidates.splice(0)) await connection.addIceCandidate(early);
          if (description.type === 'offer') await sendDescription();
        } else if (connection.remoteDescription) {
          await connection.addIceCandidate(candidate);
        } else {
          earlyCandidates.push(candidate);
        }
      });
    },
    isInterrupted: () => connection.connectionState !== 'connected',
    confirm: () => clearTimeout(timer),
    close,
  };
}
