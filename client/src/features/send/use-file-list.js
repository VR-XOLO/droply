import { LIMITS } from '@droply/shared';
import { useState } from 'react';
import { countFiles } from '@/lib/format';

const EMPTY = { items: [], notice: null, nextId: 0 };

const identify = ({ path, file }) => `${path}\n${file.size}\n${file.lastModified}`;

const rootOf = (path) => path.split('/')[0];

function describeResult({ added, unreadable, overLimit }) {
  if (overLimit) {
    return `You can share up to ${countFiles(LIMITS.maxFiles)} at once, so some were left out.`;
  }
  if (unreadable > 0) return `${countFiles(unreadable)} couldn’t be read and were left out.`;
  if (added === 0) return 'There were no files in there.';
  return null;
}

function addFiles(state, files, unreadable) {
  const items = [...state.items];
  const known = new Set(items.map(identify));
  let { nextId } = state;
  let overLimit = false;
  for (const { path, file } of files) {
    const key = identify({ path, file });
    if (known.has(key)) continue;
    if (items.length >= LIMITS.maxFiles) {
      overLimit = true;
      break;
    }
    known.add(key);
    items.push({ id: nextId++, path, file });
  }
  return {
    items,
    nextId,
    notice: describeResult({ added: files.length, unreadable, overLimit }),
  };
}

/** The files to share: `items` is [{ id, path, file }]. */
export function useFileList() {
  const [state, setState] = useState(EMPTY);
  return {
    items: state.items,
    notice: state.notice,
    add: (files, { unreadable = 0 } = {}) =>
      setState((previous) => addFiles(previous, files, unreadable)),
    /** Remove a file, or a whole folder, by the first part of its path. */
    remove: (root) =>
      setState((previous) => ({
        ...previous,
        items: previous.items.filter(({ path }) => rootOf(path) !== root),
        notice: null,
      })),
  };
}

/** One row per file or top-level folder, in the order they were added. */
export function groupByRoot(items) {
  const groups = new Map();
  for (const { path, file } of items) {
    const root = rootOf(path);
    const group = groups.get(root) ?? { root, isFolder: path !== root, count: 0, size: 0 };
    group.count += 1;
    group.size += file.size;
    groups.set(root, group);
  }
  return [...groups.values()];
}
