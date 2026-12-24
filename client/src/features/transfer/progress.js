const WINDOW_MS = 3000;
const UPDATE_EVERY_MS = 150;

/** Tracks bytes over the last few seconds to estimate speed and time left. */
export function createProgress(initialTotal = 0) {
  let totalBytes = initialTotal;
  const samples = [{ at: performance.now(), bytes: 0 }];
  let lastUpdate = 0;

  return {
    /** Change the total, for example when another file is added. */
    grow(bytes) {
      totalBytes += bytes;
    },
    /** Returns true when enough time has passed to redraw. */
    record(bytes) {
      const now = performance.now();
      if (now - lastUpdate < UPDATE_EVERY_MS && bytes < totalBytes) return false;
      lastUpdate = now;
      samples.push({ at: now, bytes });
      while (samples.length > 2 && now - samples[0].at > WINDOW_MS) samples.shift();
      return true;
    },
    read() {
      const first = samples[0];
      const last = samples.at(-1);
      const seconds = (last.at - first.at) / 1000;
      const speed = seconds > 0 ? Math.max(0, last.bytes - first.bytes) / seconds : 0;
      return {
        bytes: last.bytes,
        totalBytes,
        speed,
        secondsLeft: speed > 0 ? (totalBytes - last.bytes) / speed : null,
      };
    },
  };
}

/** Adds up progress over a run of files, from the first request until none are left. */
export function createBatch() {
  const progress = createProgress();
  let open = 0;
  let fileCount = 0;
  let doneCount = 0;
  let failedCount = 0;
  let doneBytes = 0;
  let currentBytes = 0;

  return {
    isActive: () => open > 0,
    add(size) {
      open += 1;
      fileCount += 1;
      progress.grow(size);
    },
    /** `bytes` is how far the current file has come. Returns true when it is time to redraw. */
    record(bytes) {
      currentBytes = bytes;
      return progress.record(doneBytes + bytes);
    },
    /** One file is over. `status` is done, failed or cancelled. */
    settle(size, status, { wasCurrent }) {
      open -= 1;
      if (wasCurrent) currentBytes = 0;
      if (status === 'done') {
        doneCount += 1;
        doneBytes += size;
      } else {
        progress.grow(-size);
        if (status === 'failed') failedCount += 1;
        else fileCount -= 1;
      }
      return progress.record(doneBytes + currentBytes) || open === 0;
    },
    read: () => ({
      ...progress.read(),
      active: open > 0,
      fileCount,
      doneCount,
      failedCount,
      doneBytes,
    }),
  };
}
