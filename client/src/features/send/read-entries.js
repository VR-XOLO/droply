import { LIMITS } from '@droply/shared';

const toFile = (entry) => new Promise((resolve, reject) => entry.file(resolve, reject));

async function readFolder(entry) {
  const reader = entry.createReader();
  const children = [];
  // Browsers return a folder in small groups until an empty one marks the end.
  for (;;) {
    const group = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (group.length === 0) return children;
    children.push(...group);
  }
}

/**
 * Collect dropped files, looking inside folders. Stops just past the file limit, which is
 * enough to know it was exceeded. Returns { files: [{ path, file }], unreadable }.
 */
export async function readEntries(entries) {
  const files = [];
  let unreadable = 0;
  const waiting = [...entries];
  while (waiting.length > 0 && files.length <= LIMITS.maxFiles) {
    const entry = waiting.shift();
    try {
      if (entry.isDirectory) waiting.unshift(...(await readFolder(entry)));
      else files.push({ path: entry.fullPath.slice(1), file: await toFile(entry) });
    } catch {
      unreadable += 1;
    }
  }
  return { files, unreadable };
}
