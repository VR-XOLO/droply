import { downloadZip } from 'client-zip';
import { numberedPaths } from './paths';

const MERGE_AFTER_BYTES = 16 * 1024 * 1024;
const WRITE_BYTES = 1024 * 1024;

/*
 * A sink takes one file. `open` runs just before the first byte. `close` keeps the file.
 * `abort` throws it away and may be called at any time, even before `open`.
 */

/** Hand a finished file to the browser's normal downloads. */
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Leave time for the browser to start reading before letting go of the data.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Pieces are merged into Blobs, which browsers can move out of memory. */
function createMemorySink({ type, onBlob, onAbort = () => {} }) {
  let blobs = [];
  let parts = [];
  let pending = 0;

  function merge() {
    if (parts.length > 0) blobs.push(new Blob(parts));
    parts = [];
    pending = 0;
  }

  return {
    async open() {},
    async write(bytes) {
      parts.push(bytes);
      pending += bytes.length;
      if (pending >= MERGE_AFTER_BYTES) merge();
    },
    async close() {
      merge();
      onBlob(new Blob(blobs, { type }));
      blobs = [];
    },
    async abort() {
      blobs = [];
      parts = [];
      onAbort();
    },
  };
}

export function createDownloadSink({ name, type }) {
  return createMemorySink({ type, onBlob: (blob) => saveBlob(blob, name) });
}

/**
 * Several files without folder access: collect each one, then save them all as one ZIP.
 * Files that fail are left out. `onStatus` receives building, then saved or failed.
 */
export function createZipSinks(files, onStatus) {
  const ready = [];
  let open = files.length;

  function settle() {
    open -= 1;
    if (open > 0 || ready.length === 0) return;
    const roots = new Set(files.map(({ path }) => path.split('/')[0]));
    const [root] = roots;
    const isOneFolder = roots.size === 1 && files.every(({ folder }) => folder !== '');
    onStatus('building');
    downloadZip(ready)
      .blob()
      .then((blob) => {
        saveBlob(blob, `${isOneFolder ? root : 'Droply files'}.zip`);
        onStatus('saved');
      })
      .catch(() => onStatus('failed'));
  }

  return files.map(({ path, type }) =>
    createMemorySink({
      type,
      onBlob(blob) {
        ready.push({ name: path, input: blob, size: blob.size });
        settle();
      },
      onAbort: settle,
    }),
  );
}

/**
 * Write straight to disk. The browser writes to a temporary file and only puts it in place
 * on `close`, so a file that fails its check never appears.
 * `picked` is a handle the browser has already created. Otherwise `openHandle` creates one.
 */
export function createDiskSink({ picked = null, openHandle = async () => picked }) {
  let handle = picked;
  let writable = null;
  let opening = null;
  let parts = [];
  let pending = 0;

  async function flush() {
    if (pending === 0) return;
    const block = new Blob(parts);
    parts = [];
    pending = 0;
    await writable.write(block);
  }

  return {
    open() {
      opening = (async () => {
        handle = await openHandle();
        writable = await handle.createWritable();
      })();
      return opening;
    },
    async write(bytes) {
      parts.push(bytes);
      pending += bytes.length;
      if (pending >= WRITE_BYTES) await flush();
    },
    async close() {
      await flush();
      await writable.close();
    },
    async abort() {
      parts = [];
      pending = 0;
      await opening?.catch(() => {});
      await writable?.abort().catch(() => {});
      // Creating a file leaves an empty one behind. Remove it, but nothing with content.
      if (handle && (await handle.getFile()).size === 0) await handle.remove?.();
    },
  };
}

async function exists(folder, name) {
  try {
    await folder.getFileHandle(name);
    return true;
  } catch (error) {
    if (error.name === 'NotFoundError') return false;
    if (error.name === 'TypeMismatchError') return true; // a folder has this name
    throw error;
  }
}

/**
 * One disk sink per file, keeping the folder structure. Nothing already in `root` is
 * touched: if a name is taken, "photos" is saved as "photos (1)".
 */
export function createFolderSinks(root, files) {
  const savedAs = new Map(); // first part of the path -> promise of the name used on disk
  const taken = new Set(files.map(({ path }) => path.split('/')[0].toLowerCase()));

  async function findFreeName(wanted) {
    for (const name of numberedPaths(wanted)) {
      if (name !== wanted && taken.has(name.toLowerCase())) continue;
      if (await exists(root, name)) continue;
      taken.add(name.toLowerCase());
      return name;
    }
    return wanted;
  }

  return files.map(({ path }) =>
    createDiskSink({
      async openHandle() {
        const [first, ...rest] = path.split('/');
        if (!savedAs.has(first)) savedAs.set(first, findFreeName(first));
        const parts = [await savedAs.get(first), ...rest];
        const name = parts.pop();
        let folder = root;
        for (const part of parts) folder = await folder.getDirectoryHandle(part, { create: true });
        return folder.getFileHandle(name, { create: true });
      },
    }),
  );
}
