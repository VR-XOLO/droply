const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export function formatBytes(bytes) {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`;
}

export function formatDuration(seconds) {
  const total = Math.max(1, Math.ceil(seconds));
  if (total < 60) return `${total} sec`;
  const minutes = Math.ceil(total / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

export function countFiles(count) {
  return `${count.toLocaleString('en')} ${count === 1 ? 'file' : 'files'}`;
}
