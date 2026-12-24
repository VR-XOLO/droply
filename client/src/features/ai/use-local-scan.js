import { useEffect, useState } from 'react';
import { scanFile } from '@/features/ai/local-scan';

const scanned = new WeakMap(); // File -> labels

/** Checks files as they are added. Returns [{ id, path, labels }] for the ones to warn about. */
export function useLocalScan(items) {
  const [warnings, setWarnings] = useState([]);

  useEffect(() => {
    let current = true;
    async function scan() {
      const found = [];
      for (const { id, path, file } of items) {
        // A file that cannot be read is reported when it is sent.
        if (!scanned.has(file)) scanned.set(file, await scanFile({ path, file }).catch(() => []));
        if (!current) return;
        const labels = scanned.get(file);
        if (labels.length > 0) found.push({ id, path, labels });
      }
      setWarnings(found);
    }
    scan();
    return () => {
      current = false;
    };
  }, [items]);

  return warnings;
}
