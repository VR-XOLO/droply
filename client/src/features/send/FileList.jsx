import { File, Folder, X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { WindowCard } from '@/components/WindowCard';
import { groupByRoot } from '@/features/send/use-file-list';
import { countFiles, formatBytes } from '@/lib/format';

/** What is being shared. A folder is one row, so removing it takes one click. */
export function FileList({ items, onRemove }) {
  const list = useRef(null);
  const total = items.reduce((sum, { file }) => sum + file.size, 0);

  function remove(root, index) {
    // The button that was pressed disappears, so move keyboard focus to a neighbour first.
    const buttons = [...list.current.querySelectorAll('button')];
    (buttons[index + 1] ?? buttons[index - 1])?.focus();
    onRemove(root);
  }

  return (
    <WindowCard title={countFiles(items.length)} aside={formatBytes(total)} className="w-full">
      <ul
        ref={list}
        // Without buttons inside, keyboard users could not scroll it otherwise.
        tabIndex={onRemove ? undefined : 0}
        aria-label="Files being shared"
        className="max-h-80 divide-y overflow-y-auto outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        {groupByRoot(items).map(({ root, isFolder, count, size }, index) => {
          const Icon = isFolder ? Folder : File;
          return (
            <li key={root} className="flex min-h-13 items-center gap-3 px-4 py-2 has-[button]:pr-2">
              <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate" title={root}>
                {root}
              </span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {(isFolder || count > 1) && `${countFiles(count)}, `}
                {formatBytes(size)}
              </span>
              {onRemove && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(root, index)}
                  aria-label={`Remove ${root}`}
                >
                  <X />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </WindowCard>
  );
}
