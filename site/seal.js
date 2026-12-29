// Signs files, so that anyone can check later that they are still the same. The signing key is made in this browser and
// can't be taken out of it. A seal is three texts: a list of files with their SHA-256, a signature of that list, and the
// public key. They work without Thoth too, with `sha256sum -c` and `openssl dgst`.
import { checksums } from './hash.js';
import { loadKey, saveKey } from './recordings.js';

const CURVE = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNATURE = { name: 'ECDSA', hash: 'SHA-256' };
const FIRST_LINE = '# Thoth seal, version 1';

const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
const toPem = (bytes) => `-----BEGIN PUBLIC KEY-----\n${toBase64(bytes).replace(/.{64}(?=.)/g, '$&\n')}\n-----END PUBLIC KEY-----\n`;
const fromPem = (pem) => fromBase64(pem.replace(/-----[^-]+-----|\s/g, ''));

// Browsers write a signature as two numbers of 32 bytes. OpenSSL wants the DER form.
export function toDer(raw) {
  const number = (bytes) => {
    let start = 0;
    while (start < 31 && bytes[start] === 0) start++;
    const digits = [...bytes.slice(start)];
    if (digits[0] & 0x80) digits.unshift(0);
    return [2, digits.length, ...digits];
  };
  const body = [...number(raw.slice(0, 32)), ...number(raw.slice(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}

export function fromDer(der) {
  const raw = new Uint8Array(64);
  for (let at = 2, i = 0; i < 2; i++) {
    const digits = der.slice(at + 2, at + 2 + der[at + 1]);
    const short = digits.slice(Math.max(0, digits.length - 32));
    raw.set(short, 32 * i + 32 - short.length);
    at += 2 + der[at + 1];
  }
  return raw;
}

async function newKey() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(CURVE, false, ['sign', 'verify']);
  const pem = toPem(await crypto.subtle.exportKey('spki', publicKey));
  return { privateKey, pem };
}

let own;
// Two tabs that start at once must end up with one key: saveKey() keeps the first and returns it.
const ownKey = () => {
  own ??= loadKey().then(async (key) => key ?? saveKey(await newKey()));
  own.catch(() => (own = undefined));
  return own;
};
export const ownPem = async () => (await ownKey()).pem;

const oneLine = (text) => String(text).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();

// `facts` are lines that are signed along with the files: { Name: value }. `files` is a list of { name, blob, sha256 }.
export async function makeSeal(facts, files) {
  const { privateKey, pem } = await ownKey();
  const lines = [FIRST_LINE];
  for (const [name, value] of Object.entries({ ...facts, Signed: new Date().toISOString() })) {
    if (value !== undefined && value !== '') lines.push(`# ${name}: ${oneLine(value)}`);
  }
  for (const { name, blob, sha256 } of files) lines.push(`${sha256 ?? (await checksums(blob)).sha256}  ${name}`);
  const list = `${lines.join('\n')}\n`;
  const raw = new Uint8Array(await crypto.subtle.sign(SIGNATURE, privateKey, new TextEncoder().encode(list)));
  return { list, signature: toBase64(toDer(raw)), key: pem };
}

export function readSeal({ list }) {
  const facts = {};
  const files = new Map();
  for (const line of list.split('\n')) {
    const fact = /^# ([^:]+): (.*)$/.exec(line);
    const file = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (fact) facts[fact[1]] = fact[2];
    if (file) files.set(file[2], file[1]);
  }
  return { facts, files };
}

// Whether the list is as it was signed, by whoever has the key in the seal.
export async function isGenuine(seal) {
  try {
    if (!seal.list.startsWith(`${FIRST_LINE}\n`)) return false;
    const key = await crypto.subtle.importKey('spki', fromPem(seal.key), CURVE, false, ['verify']);
    return await crypto.subtle.verify(SIGNATURE, key, fromDer(fromBase64(seal.signature)), new TextEncoder().encode(seal.list));
  } catch {
    return false;
  }
}

// A short code for a key, to compare by eye or read out: `1A2B 3C4D 5E6F 7081`.
export async function codeOf(pem) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', fromPem(pem)));
  return [...digest.slice(0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join(' ');
}

export const signatureFile = (seal) => new Blob([fromBase64(seal.signature)]);
export const signatureText = async (blob) => toBase64(await blob.arrayBuffer());
