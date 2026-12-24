import { LIMITS } from '@droply/shared';
import {
  createDiskSink,
  createDownloadSink,
  createFolderSinks,
  createZipSinks,
} from '@/features/transfer/sinks';

const canPickFile = () => 'showSaveFilePicker' in window;
const canPickFolder = () => 'showDirectoryPicker' in window;

/** True if this browser has to hold these files in memory and they are large. */
export function mustUseMemory(files) {
  const streams = files.length === 1 ? canPickFile() : canPickFolder();
  const total = files.reduce((sum, { size }) => sum + size, 0);
  return !streams && total > LIMITS.memoryWarningBytes;
}

/** Runs a file or folder picker. Returns null if the person closed it. */
async function pick(openPicker) {
  try {
    return await openPicker();
  } catch (error) {
    if (error.name === 'AbortError') return null;
    throw error;
  }
}

/**
 * Let the person choose where to save, and return one sink per file, or null if they
 * changed their mind. Browsers without that choice use their normal downloads instead.
 */
export async function chooseSinks(files, onZipStatus) {
  if (files.length === 1) {
    const [file] = files;
    if (!canPickFile()) return [createDownloadSink(file)];
    const picked = await pick(() => window.showSaveFilePicker({ suggestedName: file.name }));
    return picked && [createDiskSink({ picked })];
  }

  if (!canPickFolder()) return createZipSinks(files, onZipStatus);
  const folder = await pick(() =>
    window.showDirectoryPicker({ id: 'droply', mode: 'readwrite', startIn: 'downloads' }),
  );
  return folder && createFolderSinks(folder, files);
}
