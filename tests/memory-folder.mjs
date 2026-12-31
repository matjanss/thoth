// A folder in memory, as far as Thoth uses one.
export const missing = (name) => { throw new DOMException(name, 'NotFoundError'); };
export function makeFolder() {
  const children = new Map();
  const at = (kind, make) => async (name, { create = false } = {}) => {
    if (!children.has(name) && create) children.set(name, make(name));
    return children.get(name)?.kind === kind ? children.get(name) : missing(name);
  };
  return {
    kind: 'directory',
    children,
    getDirectoryHandle: at('directory', () => makeFolder()),
    getFileHandle: at('file', makeFile),
    async removeEntry(name) { if (!children.delete(name)) missing(name); },
    async* keys() { yield* [...children.keys()]; },
    async* entries() { yield* [...children.entries()]; },
  };
}
function makeFile(name) {
  let content = new Blob();
  return {
    kind: 'file',
    getFile: async () => Object.defineProperty(content, 'name', { value: name, configurable: true }),
    set: (value) => (content = new Blob([value])),
    async createWritable() {
      const parts = [];
      return { write: async (part) => parts.push(part), close: async () => (content = new Blob(parts)) };
    },
  };
}
// The paths of all files in it
export const names = (folder) => [...folder.children].flatMap(([name, item]) => (item.children ? names(item).map((inside) => `${name}/${inside}`) : [name])).sort();
