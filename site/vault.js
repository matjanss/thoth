// Encryption of what Thoth keeps, with age (https://age-encryption.org), so that its own program can open the files as well.
// - Every file and every item in the database is encrypted for two keys: the user's own one, and the recovery key.
// - The own key is stored too, itself encrypted with the password, and once more for the recovery key. Whoever knows the
//   password or has the recovery key can so open everything. The recovery key itself is not stored anywhere.
// - Both keys are of age's hybrid kind, ML-KEM-768 with X25519, so that a quantum computer can't open what is copied today. A
//   password has no such weakness: scrypt and ChaCha20-Poly1305 are symmetric.
// Not encrypted: the models, the settings, and the number, size and time of the files.
import { t } from './i18n.js';

export const SEALED = '.age.txt'; // Behind the name of an encrypted file. Chrome sends the names of files that end in .age to Google; see home.js.
const MAGIC = 'age-encryption.org/v1\n';
const ARMOR = '-----BEGIN AGE ENCRYPTED FILE-----';
const BINARY = 'application/octet-stream';

let library;
const age = () => (library ??= import('./lib/age-0.4.0/age.js'));

let own; // While encryption is on: { identity, recipients: [own, recovery], mark }
const identities = new Set(); // Everything that can open something now

export const isOn = () => Boolean(own);
export const mark = () => own?.mark;

// `keys` as from makeKeys() or openKey(). From now on, everything that is stored is encrypted for these.
export function useKeys(keys) {
  own = keys;
  identities.add(keys.identity);
}
export const addIdentity = (identity) => identities.add(identity);
export const otherIdentities = () => [...identities].filter((identity) => identity !== own?.identity);
// What is stored from now on is not encrypted. What is can still be opened. Gives the way back.
export function stopSealing() {
  const before = own;
  own = undefined;
  return () => (own = before);
}

// Files and items

export class SealError extends Error {}

export const isSealed = async (blob) => (await blob.slice(0, MAGIC.length).text()) === MAGIC;

export async function seal(blob) {
  const { recipients } = own; // Before anything else, because encryption can be switched off in the meantime.
  const { Encrypter } = await age();
  const encrypter = new Encrypter();
  for (const recipient of recipients) encrypter.addRecipient(recipient);
  return new Response(await encrypter.encrypt(blob.stream()), { headers: { 'content-type': BINARY } }).blob();
}

// Fails with a SealError if none of the keys opens it or if it is damaged, and with the browser's own error if it can't be read.
export async function unseal(blob, type = '', keys = identities) {
  const { Decrypter } = await age();
  const decrypter = new Decrypter();
  for (const identity of keys) decrypter.addIdentity(identity);
  try {
    const content = await new Response(await decrypter.decrypt(blob.stream())).blob();
    return content.slice(0, content.size, type);
  } catch {
    await blob.slice(0, 1).arrayBuffer();
    throw new SealError(t('it is encrypted with another key, or damaged'));
  }
}
export const opens = async (blob, keys) => unseal(blob, '', keys).then(() => true, (error) => {
  if (error instanceof SealError) return false;
  throw error;
});

export const sealText = (text) => seal(new Blob([text]));
export const unsealText = async (blob) => (await unseal(blob)).text();

// What the database needs to find an item, and to tell the parts of a running recording from the rest
const PLAIN = ['id', 'meeting', 'tab', 'of', 'number'];

// An item for the database. Its files stay apart, so that their size is known without opening them.
export async function sealItem(item) {
  if (!own) return item;
  const result = {};
  const facts = {};
  const types = {};
  for (const [key, value] of Object.entries(item)) {
    if (PLAIN.includes(key)) result[key] = value;
    else if (value instanceof Blob) {
      types[key] = value.type;
      result[key] = await seal(value);
    } else facts[key] = ArrayBuffer.isView(value) ? [...value] : value;
  }
  return { ...result, sealed: await sealText(JSON.stringify({ facts, types })) };
}

export const isSealedItem = (item) => item?.sealed instanceof Blob;
export async function openItem(item) {
  if (!isSealedItem(item)) return item;
  const { sealed, ...rest } = item;
  const { facts, types } = JSON.parse(await unsealText(sealed));
  for (const [key, value] of Object.entries(rest)) if (value instanceof Blob) rest[key] = await unseal(value, types[key]);
  return { ...facts, ...rest };
}

// Keys

const markOf = async (recipient) => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(recipient)));
  return [...digest.slice(0, 4)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

// New keys, with the recovery key as `recovery`. Nothing is stored or used yet.
export async function makeKeys() {
  const { generateHybridIdentity, identityToRecipient } = await age();
  const identity = await generateHybridIdentity();
  const recovery = await generateHybridIdentity();
  const recipients = [await identityToRecipient(identity), await identityToRecipient(recovery)];
  return { identity, recovery, recipients, mark: await markOf(recipients[0]) };
}

// The own key as a file of the age program, which also tells for whom else to encrypt. That is safe there, because nobody can
// change it without the password.
const keyText = ({ identity, recipients }) => `# The key of Thoth. Opens the encrypted files with: age -d -i <this file> <encrypted file>
# recovery: ${recipients[1]}
${identity}
`;
async function readKeyText(text) {
  const { identityToRecipient } = await age();
  const [identity] = /^AGE-SECRET-KEY-PQ-1[0-9A-Z]+$/m.exec(text) ?? [];
  const [, recovery] = /^# recovery: (age1pq1[0-9a-z]+)$/m.exec(text) ?? [];
  if (!identity || !recovery) throw new Error(t('the file with the key is damaged'));
  const recipient = await identityToRecipient(identity);
  return { identity, recipients: [recipient, recovery], mark: await markOf(recipient) };
}

async function lockUp(text, prepare) {
  const { armor, Encrypter } = await age();
  const encrypter = new Encrypter();
  prepare(encrypter);
  return `${armor.encode(await encrypter.encrypt(text))}\n`;
}
async function openUp(text, prepare) {
  const { armor, Decrypter } = await age();
  const decrypter = new Decrypter();
  prepare(decrypter);
  const bytes = armor.decode(text);
  try {
    return await decrypter.decrypt(bytes, 'text');
  } catch {
    return undefined;
  }
}

// What is stored of the keys: { key, recovery, mark }, both as text
export const lockKeys = async (keys, password) => ({
  key: await lockUp(keyText(keys), (encrypter) => encrypter.setPassphrase(password.normalize('NFC'))),
  recovery: await lockUp(keyText(keys), (encrypter) => encrypter.addRecipient(keys.recipients[1])),
  mark: keys.mark,
});
export const isKeyFile = (text) => typeof text === 'string' && text.trimStart().startsWith(ARMOR);

// Resolves to undefined if the password is wrong.
export async function openKey(key, password) {
  const text = await openUp(key, (decrypter) => decrypter.addPassphrase(password.normalize('NFC')));
  return text && readKeyText(text);
}

// The recovery key out of what the user typed or pasted, which can be the whole file. Undefined if it isn't one.
export async function readRecovery(typed) {
  const [identity] = /AGE-SECRET-KEY-PQ-1[0-9A-Z]+/.exec(typed.toUpperCase().replace(/[^\S\n]+/g, '')) ?? [];
  const { identityToRecipient } = await age();
  return identity && identityToRecipient(identity).then(() => identity, () => undefined);
}
export async function openWithRecovery(recovery, identity) {
  const text = await openUp(recovery, (decrypter) => decrypter.addIdentity(identity));
  return text && readKeyText(text);
}

export const recoveryFile = ({ recovery, recipients }) => `# ${t('The recovery key of Thoth. It opens your encrypted meetings without the password. Keep it safe, and not next to the meetings.')}
# public key: ${recipients[1]}
${recovery}
`;
