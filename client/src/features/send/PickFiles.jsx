import { useRef } from 'react';
import { Button } from '@/components/ui/button';

export const canPickFolders = 'webkitdirectory' in document.createElement('input');

/** A button that opens the file window, or the folder window with `folder`. */
export function PickFiles({ onAdd, folder = false, children, ...buttonProps }) {
  const input = useRef(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        webkitdirectory={folder ? '' : undefined}
        onChange={(event) => {
          onAdd(
            [...event.target.files].map((file) => ({
              path: file.webkitRelativePath || file.name,
              file,
            })),
          );
          // Lets the same file be picked again after it was removed.
          event.target.value = '';
        }}
      />
      <Button {...buttonProps} onClick={() => input.current.click()}>
        {children}
      </Button>
    </>
  );
}
