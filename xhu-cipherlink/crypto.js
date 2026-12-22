const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const PROTOCOL = 'CipherLink/v1';

function requireCrypto() {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto saknas. Öppna appen via localhost i en modern webbläsare.');
  }
  return globalThis.crypto;
}

export function bytesToBase64Url(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  const base64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(binary, 'binary').toString('base64');
  return base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

export function base64UrlToBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/u.test(value)) {
    throw new Error('Ogiltig base64url-data.');
  }
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  let binary;
  try {
    binary = typeof atob === 'function'
      ? atob(padded)
      : Buffer.from(padded, 'base64').toString('binary');
  } catch {
    throw new Error('Ogiltig base64url-data.');
  }
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  if (bytesToBase64Url(bytes) !== value) throw new Error('Base64url-datan använder en icke-kanonisk kodning.');
  return bytes;
}

function concatBytes(...parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function equalBytes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

export async function createEphemeralIdentity() {
  const webCrypto = requireCrypto();
  const keyPair = await webCrypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const publicKey = new Uint8Array(await webCrypto.subtle.exportKey('raw', keyPair.publicKey));
  return { privateKey: keyPair.privateKey, publicKey };
}

export async function deriveSession(identity, remotePublicBytes, role) {
  const webCrypto = requireCrypto();
  if (!['initiator', 'responder'].includes(role)) throw new Error('Ogiltig sessionsroll.');
  if (!(remotePublicBytes instanceof Uint8Array) || remotePublicBytes.length !== 65) throw new Error('Ogiltig publik sessionsnyckel.');
  if (equalBytes(identity.publicKey, remotePublicBytes)) throw new Error('Sessionsnycklarna får inte vara identiska.');

  let remotePublicKey;
  try {
    remotePublicKey = await webCrypto.subtle.importKey(
      'raw',
      remotePublicBytes,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
  } catch {
    throw new Error('Den andra partens sessionsnyckel är ogiltig.');
  }

  const sharedSecret = new Uint8Array(await webCrypto.subtle.deriveBits(
    { name: 'ECDH', public: remotePublicKey },
    identity.privateKey,
    256
  ));
  const initiatorPublic = role === 'initiator' ? identity.publicKey : remotePublicBytes;
  const responderPublic = role === 'responder' ? identity.publicKey : remotePublicBytes;
  const transcript = concatBytes(encoder.encode(`${PROTOCOL}|transcript|`), initiatorPublic, responderPublic);
  const transcriptHash = new Uint8Array(await webCrypto.subtle.digest('SHA-256', transcript));
  const hkdfKey = await webCrypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveBits']);
  const material = new Uint8Array(await webCrypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: transcriptHash,
      info: encoder.encode(`${PROTOCOL}|directional-keys`)
    },
    hkdfKey,
    512
  ));
  const initiatorToResponder = material.slice(0, 32);
  const responderToInitiator = material.slice(32, 64);
  const txBytes = role === 'initiator' ? initiatorToResponder : responderToInitiator;
  const rxBytes = role === 'initiator' ? responderToInitiator : initiatorToResponder;
  const [txKey, rxKey] = await Promise.all([
    webCrypto.subtle.importKey('raw', txBytes, { name: 'AES-GCM', length: 256 }, false, ['encrypt']),
    webCrypto.subtle.importKey('raw', rxBytes, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
  ]);
  const sasDigest = new Uint8Array(await webCrypto.subtle.digest(
    'SHA-256',
    concatBytes(encoder.encode(`${PROTOCOL}|sas|`), sharedSecret, transcriptHash)
  ));
  const securityCode = Array.from(sasDigest.slice(0, 12), byte => byte.toString(16).padStart(2, '0'))
    .join('')
    .match(/.{4}/gu)
    .join(' ')
    .toUpperCase();

  sharedSecret.fill(0);
  material.fill(0);
  txBytes.fill(0);
  rxBytes.fill(0);
  return { txKey, rxKey, securityCode };
}

function nonceFor(sequence) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error('Ogiltigt sekvensnummer.');
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setBigUint64(4, BigInt(sequence), false);
  return nonce;
}

function additionalData(sequence) {
  return encoder.encode(`${PROTOCOL}|secure-envelope|${sequence}`);
}

export async function encryptEnvelope(txKey, payload, sequence) {
  const webCrypto = requireCrypto();
  const cleartext = encoder.encode(JSON.stringify(payload));
  if (cleartext.length > 32_768) throw new Error('Meddelandet är för stort.');
  const ciphertext = await webCrypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonceFor(sequence), additionalData: additionalData(sequence), tagLength: 128 },
    txKey,
    cleartext
  );
  return JSON.stringify({ v: 1, t: 'secure', n: sequence, c: bytesToBase64Url(new Uint8Array(ciphertext)) });
}

export async function decryptEnvelope(rxKey, serialized, highestSequence = 0) {
  if (typeof serialized !== 'string' || serialized.length > 60_000) throw new Error('Ogiltigt eller för stort datapaket.');
  let envelope;
  try { envelope = JSON.parse(serialized); } catch { throw new Error('Datapaketet är inte giltig JSON.'); }
  if (!envelope || envelope.v !== 1 || envelope.t !== 'secure' || !Number.isSafeInteger(envelope.n) || envelope.n < 1 || typeof envelope.c !== 'string') {
    throw new Error('Ogiltigt krypterat datapaket.');
  }
  if (envelope.n <= highestSequence) throw new Error('Ett gammalt eller återspelat datapaket stoppades.');
  let cleartext;
  try {
    cleartext = await requireCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv: nonceFor(envelope.n), additionalData: additionalData(envelope.n), tagLength: 128 },
      rxKey,
      base64UrlToBytes(envelope.c)
    );
  } catch {
    throw new Error('Krypteringskontrollen misslyckades. Sessionen kan vara manipulerad.');
  }
  let payload;
  try { payload = JSON.parse(decoder.decode(cleartext)); } catch { throw new Error('Det dekrypterade innehållet är ogiltigt.'); }
  return { payload, sequence: envelope.n };
}

export function encodeSignal(signal) {
  const json = JSON.stringify(signal);
  return `CL1.${bytesToBase64Url(encoder.encode(json))}`;
}

export function decodeSignal(value, expectedType) {
  if (typeof value !== 'string') throw new Error('Anslutningskoden saknas.');
  const normalized = value.trim();
  if (normalized.length > 250_000) throw new Error('Anslutningskoden är för stor.');
  if (!normalized.startsWith('CL1.')) throw new Error('Det här är inte en giltig CipherLink-kod.');
  let signal;
  try { signal = JSON.parse(decoder.decode(base64UrlToBytes(normalized.slice(4)))); } catch { throw new Error('Anslutningskoden är skadad eller ofullständig.'); }
  if (!signal || signal.app !== 'CipherLink' || signal.v !== 1 || signal.type !== expectedType || typeof signal.sdp !== 'string' || typeof signal.pub !== 'string') {
    throw new Error(`Koden är inte ett giltigt ${expectedType === 'offer' ? 'erbjudande' : 'svar'}.`);
  }
  if (signal.sdp.length > 200_000 || !signal.sdp.startsWith('v=0')) throw new Error('Kodens anslutningsdata är ogiltig.');
  const publicKey = base64UrlToBytes(signal.pub);
  if (publicKey.length !== 65) throw new Error('Kodens publika sessionsnyckel är ogiltig.');
  return { ...signal, publicKey };
}

export { PROTOCOL };
