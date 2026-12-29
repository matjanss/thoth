// Protects a file with a password: AES-256-GCM, with a key made from the password by PBKDF2.
// Layout: MAGIC, 16 bytes of salt, 7 random bytes, and then pieces of 4 MB, each with a 16-byte check of its own.
// A piece's number and whether it is the last one are part of its check, so pieces can't be moved, removed or added.
import { pieces } from './hash.js';

const MAGIC = new TextEncoder().encode('THOTHLOCK1');
const ROUNDS = 600000;
const HEAD = MAGIC.length + 16 + 7;
const PIECE = 4 * 1024 * 1024;
export const SHORTEST = 10; // Characters of a password

async function keyOf(password, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function numbered(start, index, last) {
  const iv = new Uint8Array(12);
  iv.set(start);
  new DataView(iv.buffer).setUint32(7, index);
  iv[11] = last ? 1 : 0;
  return { name: 'AES-GCM', iv };
}

export async function lock(blob, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const start = crypto.getRandomValues(new Uint8Array(7));
  const key = await keyOf(password, salt);
  const count = Math.ceil(blob.size / PIECE);
  const parts = [MAGIC, salt, start];
  let index = 0;
  for await (const bytes of pieces(blob)) {
    // As a Blob of its own, which the browser can keep on disk.
    parts.push(new Blob([await crypto.subtle.encrypt(numbered(start, index, ++index === count), key, bytes)]));
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}

export async function isLocked(blob) {
  const head = new Uint8Array(await blob.slice(0, MAGIC.length).arrayBuffer());
  return head.length === MAGIC.length && head.every((byte, i) => byte === MAGIC[i]);
}

// Resolves to undefined if the password is wrong or the file was changed: there is no telling which.
export async function unlock(blob, password) {
  const head = new Uint8Array(await blob.slice(MAGIC.length, HEAD).arrayBuffer());
  const key = await keyOf(password, head.slice(0, 16));
  const count = Math.ceil((blob.size - HEAD) / (PIECE + 16));
  const parts = [];
  try {
    for (let i = 0; i < count; i++) {
      const from = HEAD + i * (PIECE + 16);
      const bytes = await blob.slice(from, from + PIECE + 16).arrayBuffer();
      parts.push(new Blob([await crypto.subtle.decrypt(numbered(head.slice(16), i, i === count - 1), key, bytes)]));
    }
  } catch (error) {
    if (error.name === 'OperationError') return undefined;
    throw error;
  }
  return count ? new Blob(parts) : undefined;
}
