import { TriangleAlert } from 'lucide-react';

const list = new Intl.ListFormat('en');

/** Warns about private details found in the browser. It never blocks sharing. */
export function ScanWarning({ warnings }) {
  return (
    <div role="status">
      {warnings.length > 0 && (
        <div className="mt-4 rounded-2xl border-2 border-primary p-4">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
            Check these before you share
          </p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
            {warnings.map(({ id, path, labels }) => (
              <li key={id} className="break-words">
                <span className="font-medium">{path}</span> may contain {list.format(labels)}.
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">
            This check runs in your browser and can miss things.
          </p>
        </div>
      )}
    </div>
  );
}
