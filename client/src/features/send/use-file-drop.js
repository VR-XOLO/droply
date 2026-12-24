import { useEffect, useEffectEvent, useState } from 'react';
import { readEntries } from '@/features/send/read-entries';

/** Must run during the drop event: the browser clears its data straight afterwards. */
function takeEntries(dataTransfer) {
  return [...dataTransfer.items]
    .filter(({ kind }) => kind === 'file')
    .map((item) => item.webkitGetAsEntry())
    .filter(Boolean);
}

/**
 * Accept files and folders dropped anywhere on the page.
 * Returns whether something is being dragged over it.
 */
export function useFileDrop(enabled, onDrop) {
  const [dragging, setDragging] = useState(false);
  const handleDrop = useEffectEvent(onDrop);

  useEffect(() => {
    const hasFiles = (event) => event.dataTransfer?.types.includes('Files');
    let current = true;

    // Always handled, so that a stray drop never navigates away from a live share.
    function onDragOver(event) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = enabled ? 'copy' : 'none';
      setDragging(enabled);
    }
    function onDragLeave(event) {
      if (event.relatedTarget === null) setDragging(false);
    }
    async function onDropEvent(event) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      if (!enabled) return;
      const result = await readEntries(takeEntries(event.dataTransfer));
      // Ignore a slow folder that finishes after the link was created.
      if (current) handleDrop(result.files, result);
    }

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDropEvent);
    return () => {
      current = false;
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDropEvent);
    };
  }, [enabled]);

  return dragging;
}
