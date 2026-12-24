import { LIMITS } from '@droply/shared';
import { Button } from '@/components/ui/button';
import { fitsInOneRequest } from '@/features/ai/file-kinds';
import { countFiles, formatBytes } from '@/lib/format';

/** As many files as fit, leaving out any the local check warned about. */
export function suggestChoice(files, warnings) {
  const flagged = new Set(warnings.map(({ id }) => id));
  const chosen = [];
  for (const entry of files) {
    if (chosen.length === LIMITS.aiMaxFiles) break;
    if (!flagged.has(entry.id) && fitsInOneRequest([...chosen, entry])) chosen.push(entry);
  }
  return new Set(chosen.map(({ id }) => id));
}

/**
 * The consent step: which files go to Google, and what happens to them there. The parent keeps
 * the choice, so an unticked file stays unticked after an error.
 */
export function ChooseFiles({ files, warnings, chosenIds, onChoose, onSend, onCancel }) {
  const flagged = new Set(warnings.map(({ id }) => id));
  const chosen = files.filter(({ id }) => chosenIds.has(id));
  const fits = fitsInOneRequest(chosen);

  function toggle(id) {
    const next = new Set(chosenIds);
    if (!next.delete(id)) next.add(id);
    onChoose(next);
  }

  return (
    <>
      <p className="mt-2 max-w-[60ch]">
        The files you tick, with their names, go through our server to Google Gemini. We don’t keep
        them. Google may use them to improve its products, and people there may read them, so leave
        out anything private.
      </p>
      <fieldset className="mt-4">
        <legend className="sr-only">Files to send to Google Gemini</legend>
        <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border">
          {files.map(({ id, path, file }) => (
            <li key={id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  checked={chosenIds.has(id)}
                  onChange={() => toggle(id)}
                  className="size-5 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate" title={path}>
                    {path}
                  </span>
                  {flagged.has(id) && (
                    <span className="block text-sm font-semibold">May contain private details</span>
                  )}
                </span>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  {formatBytes(file.size)}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <p role="status" className="mt-2 text-sm font-semibold empty:hidden">
        {!fits && `Pick up to ${countFiles(LIMITS.aiMaxFiles)}, and no more than 10 MB in total.`}
      </p>
      <p className="mt-3 max-w-[60ch] text-sm text-muted-foreground">
        By sending them you confirm that you are 18 or older and not in the European Economic Area,
        the UK or Switzerland, where Google’s free service isn’t offered.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={!fits || chosen.length === 0} onClick={() => onSend(chosen)}>
          Send {countFiles(chosen.length)} to Google
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </>
  );
}
