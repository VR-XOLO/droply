import { LIMITS } from '@droply/shared';
import { CLIENT_ERRORS, DroplyError } from '@/lib/api';
import { createCipher, randomSalt, SALT_BYTES, TAG_BYTES } from './crypto';

const PROTOCOL_VERSION = 2;
const CONTROL = 0;
const CHUNK = 1;
const HIGH_WATER_BYTES = 4 * 1024 * 1024;
const LOW_WATER_BYTES = 1024 * 1024;

// One byte of each frame says whether it is a message or file data.
export const MAX_PAYLOAD_BYTES = LIMITS.maxFrameBytes - TAG_BYTES - 1;

function createDeferred() {
  const deferred = {};
  deferred.promise = new Promise((resolve, reject) => Object.assign(deferred, { resolve, reject }));
  return deferred;
}

/**
 * Wraps a WebRTC data channel so that everything sent is encrypted with the link key.
 * Handlers: onReady(), onControl(message), onChunk(bytes), onClose(error or null).
 * Incoming frames are handled one at a time, waiting for each handler to finish.
 */
export function createSecureChannel({ channel, linkKey, role, handlers }) {
  const localSalt = randomSalt();
  const cipher = createDeferred();
  let gotHello = false;
  let openedFrames = 0;
  let closed = false;
  let incoming = Promise.resolve();
  let outgoing = cipher.promise;

  channel.binaryType = 'arraybuffer';
  channel.bufferedAmountLowThreshold = LOW_WATER_BYTES;
  outgoing.catch(() => {});

  function finish(error) {
    if (closed) return;
    closed = true;
    cipher.reject(error ?? new DroplyError(CLIENT_ERRORS.disconnected));
    channel.close();
    handlers.onClose(error);
  }

  function sendHello() {
    channel.send(new Uint8Array([PROTOCOL_VERSION, ...localSalt]));
  }

  async function handleHello(data) {
    const hello = new Uint8Array(data);
    if (hello.length !== SALT_BYTES + 1 || hello[0] !== PROTOCOL_VERSION) {
      throw new DroplyError(CLIENT_ERRORS.protocol);
    }
    const remoteSalt = hello.slice(1);
    const isSender = role === 'sender';
    cipher.resolve(
      await createCipher({
        linkKey,
        role,
        senderSalt: isSender ? localSalt : remoteSalt,
        receiverSalt: isSender ? remoteSalt : localSalt,
      }),
    );
    handlers.onReady();
  }

  async function handleFrame(data) {
    const { open } = await cipher.promise;
    let plain;
    try {
      plain = new Uint8Array(await open(data));
    } catch {
      // A wrong key shows up on the very first frame.
      const code = openedFrames === 0 ? CLIENT_ERRORS.badKey : CLIENT_ERRORS.protocol;
      throw new DroplyError(code);
    }
    openedFrames += 1;
    if (closed) return;

    const body = plain.subarray(1);
    if (plain[0] === CHUNK) await handlers.onChunk(body);
    else if (plain[0] === CONTROL) {
      await handlers.onControl(JSON.parse(new TextDecoder().decode(body)));
    } else throw new DroplyError(CLIENT_ERRORS.protocol);
  }

  channel.onmessage = ({ data }) => {
    const handle = gotHello ? handleFrame : handleHello;
    gotHello = true;
    incoming = incoming
      .then(() => (closed ? undefined : handle(data)))
      .catch((error) => {
        finish(error instanceof DroplyError ? error : new DroplyError(CLIENT_ERRORS.protocol));
      });
  };
  channel.onclose = () => finish(null);
  if (channel.readyState === 'open') sendHello();
  else channel.onopen = sendHello;

  function send(type, body) {
    const plain = new Uint8Array(body.length + 1);
    plain[0] = type;
    plain.set(body, 1);
    outgoing = outgoing.then(async () => {
      const { seal } = await cipher.promise;
      const frame = await seal(plain);
      if (closed || channel.readyState !== 'open') {
        throw new DroplyError(CLIENT_ERRORS.disconnected);
      }
      channel.send(frame);
    });
    // The caller may ignore the result, for example when sending an acknowledgement.
    outgoing.catch(() => {});
    return outgoing;
  }

  /** Wait until the browser has pushed out enough of what is already queued. */
  function drained() {
    if (closed || channel.bufferedAmount <= HIGH_WATER_BYTES) return undefined;
    return new Promise((resolve) => {
      const done = () => {
        channel.removeEventListener('bufferedamountlow', done);
        channel.removeEventListener('close', done);
        resolve();
      };
      channel.addEventListener('bufferedamountlow', done);
      channel.addEventListener('close', done);
    });
  }

  return {
    sendControl: (message) => send(CONTROL, new TextEncoder().encode(JSON.stringify(message))),
    async sendChunk(bytes) {
      await drained();
      await send(CHUNK, bytes);
    },
    close: () => finish(null),
  };
}
