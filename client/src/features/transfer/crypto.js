const KEY_BYTES = 32;
const COUNTER_LIMIT = Number.MAX_SAFE_INTEGER;
const LINK_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const SALT_BYTES = 32;
export const TAG_BYTES = 16;

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function fromBase64Url(text) {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** The secret that goes after the # in a share link. */
export function generateLinkKey() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

export function isLinkKey(text) {
  return LINK_KEY_PATTERN.test(text);
}

export function randomSalt() {
  return crypto.getRandomValues(new Uint8Array(SALT_BYTES));
}

/** Encrypt some text with the link key, for storing on the server. */
export async function sealText(linkKey, text) {
  const salt = randomSalt();
  const key = await deriveTextKey(linkKey, salt, 'encrypt');
  const plain = new TextEncoder().encode(text);
  // The salt is new every time, so each key encrypts only one text.
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: createNonce(0) }, key, plain);
  const bytes = new Uint8Array(SALT_BYTES + sealed.byteLength);
  bytes.set(salt, 0);
  bytes.set(new Uint8Array(sealed), SALT_BYTES);
  return toBase64Url(bytes);
}

/** Rejects if the key is wrong or the text was changed. */
export async function openText(linkKey, data) {
  const bytes = fromBase64Url(data);
  const key = await deriveTextKey(linkKey, bytes.subarray(0, SALT_BYTES), 'decrypt');
  const sealed = bytes.subarray(SALT_BYTES);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: createNonce(0) }, key, sealed);
  return new TextDecoder().decode(plain);
}

async function deriveTextKey(linkKey, salt, usage) {
  const secret = await crypto.subtle.importKey('raw', fromBase64Url(linkKey), 'HKDF', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt,
      info: new TextEncoder().encode('droply v2 description'),
    },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

function createNonce(counter) {
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setBigUint64(4, BigInt(counter));
  return nonce;
}

/**
 * Derive this connection's keys. Fresh salts from both sides mean a key is never
 * reused between connections, so counting nonces up from zero is safe.
 *
 * Calls to `seal` and `open` must not overlap: frames are numbered in call order.
 */
export async function createCipher({ linkKey, role, senderSalt, receiverSalt }) {
  const salt = new Uint8Array(SALT_BYTES * 2);
  salt.set(senderSalt, 0);
  salt.set(receiverSalt, SALT_BYTES);

  const secret = await crypto.subtle.importKey('raw', fromBase64Url(linkKey), 'HKDF', false, [
    'deriveKey',
  ]);
  const derive = (direction, usage) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt, info: new TextEncoder().encode(direction) },
      secret,
      { name: 'AES-GCM', length: 256 },
      false,
      [usage],
    );

  const toReceiver = 'droply v1 sender to receiver';
  const toSender = 'droply v1 receiver to sender';
  const isSender = role === 'sender';
  const [sealKey, openKey] = await Promise.all([
    derive(isSender ? toReceiver : toSender, 'encrypt'),
    derive(isSender ? toSender : toReceiver, 'decrypt'),
  ]);

  let sealed = 0;
  let opened = 0;
  function next(counter) {
    if (counter >= COUNTER_LIMIT) throw new Error('Too many frames for one key');
    return { name: 'AES-GCM', iv: createNonce(counter) };
  }

  return {
    seal: (plain) => crypto.subtle.encrypt(next(sealed++), sealKey, plain),
    /** Rejects if the key is wrong or the frame was changed, repeated or reordered. */
    open: (frame) => crypto.subtle.decrypt(next(opened++), openKey, frame),
  };
}
