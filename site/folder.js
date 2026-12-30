// Writes files into a folder that the user picked. Only Edge and Chrome offer this.
import { t } from './i18n.js';

export const canPick = () => 'showDirectoryPicker' in globalThis;

// Resolves to undefined if the user changes their mind.
export async function pickFolder() {
  try {
    return await showDirectoryPicker({ id: 'thoth', mode: 'readwrite', startIn: 'documents' });
  } catch (error) {
    if (error.name === 'AbortError') return undefined;
    throw error;
  }
}

const ACCESS = { mode: 'readwrite' };
export const isAllowed = async (folder) => (await folder.queryPermission(ACCESS)) === 'granted';
export const askAccess = async (folder) => (await folder.requestPermission(ACCESS)) === 'granted'; // Only right after a click

export async function fileExists(folder, name) {
  try {
    await folder.getFileHandle(name);
    return true;
  } catch (error) {
    if (error.name === 'NotFoundError') return false;
    if (error.name === 'TypeMismatchError') return true; // A folder with that name
    throw error;
  }
}

// `base` itself, or with a number behind it, so that nothing that is already there gets overwritten.
export async function freeName(folder, base, endings) {
  for (let i = 1; ; i++) {
    const name = i === 1 ? base : `${base} (${i})`;
    const taken = await Promise.all(endings.map((ending) => fileExists(folder, name + ending)));
    if (!taken.includes(true)) return name;
  }
}

// Resolves once the file is complete. Until then, the browser keeps what was there before.
export async function writeFile(folder, name, content) {
  const isNew = !(await fileExists(folder, name));
  const file = await folder.getFileHandle(name, { create: true });
  const blob = new Blob([content]);
  try {
    const stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
    if ((await file.getFile()).size !== blob.size) throw new Error(t('the file is incomplete'));
  } catch (error) {
    if (isNew) await folder.removeEntry(name).catch(() => {});
    throw error;
  }
}

// The meetings' files that are directly in the folder: [{ name, file }]
export async function listFiles(folder) {
  const found = [];
  for await (const [name, handle] of folder.entries()) {
    if (handle.kind === 'file' && /\.(zip|thoth)$/i.test(name)) found.push({ name, file: await handle.getFile() });
  }
  return found;
}

export const fileIn = async (folder, name) => (await folder.getFileHandle(name)).getFile();

export const deleteFile = async (folder, name) => {
  if (await fileExists(folder, name)) await folder.removeEntry(name);
};
