import { LIMITS } from '@droply/shared';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { splitExtension } from '@/features/transfer/paths';

const FIELD =
  'mt-1 w-full rounded-md border-2 border-input bg-card px-3 py-2 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';

const KINDS = {
  credentials: 'Password or key',
  personal: 'Personal details',
  financial: 'Financial details',
  health: 'Health details',
  confidential: 'Confidential',
};

function parseTags(text) {
  const tags = text.split(',').map((tag) => tag.trim().slice(0, LIMITS.aiTagLength).trim());
  return [...new Set(tags)].filter(Boolean).slice(0, LIMITS.aiMaxTags);
}

function Field({ label, hint, children }) {
  const id = useId();
  return (
    <div className="mt-4">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && <span className="ml-2 text-sm text-muted-foreground">{hint}</span>}
      {children(id)}
    </div>
  );
}

/** `files` were sent to Gemini and `answer` refers to them by position. */
export function ReviewSuggestions({ files, answer, saving, onSave, onDiscard }) {
  const [title, setTitle] = useState(answer.title);
  const [summary, setSummary] = useState(answer.summary);
  const [tags, setTags] = useState(answer.tags.join(', '));
  const [stems, setStems] = useState(() =>
    Object.fromEntries(answer.names.map(({ index, name }) => [files[index].id, name])),
  );
  const renamed = files.filter(({ id }) => id in stems);

  function save(event) {
    event.preventDefault();
    const names = renamed
      .map(({ id, name }) => {
        // A slash would make it a path. The original extension always stays.
        const stem = stems[id].replace(/[/\\]/g, '-').trim();
        return { fileId: id, original: name, stem, name: stem + splitExtension(name).extension };
      })
      .filter(({ stem, name, original }) => stem && name !== original)
      .map(({ fileId, name }) => ({ fileId, name }));
    onSave({ title: title.trim(), summary: summary.trim(), tags: parseTags(tags), names });
  }

  return (
    <form onSubmit={save}>
      {answer.findings.length > 0 && (
        <div className="mt-3 rounded-lg border-2 border-primary p-4">
          <p className="font-semibold">Gemini noticed private details. Only you can see this.</p>
          <ul className="mt-2 space-y-1">
            {answer.findings.map(({ index, kind, note }, position) => (
              <li key={position} className="break-words">
                <span className="font-medium">{files[index].name}</span>: {KINDS[kind]}. {note}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-2 text-muted-foreground">
        AI can be wrong. Change what you like, or empty a box to leave it out.
      </p>
      <Field label="Title">
        {(id) => (
          <input
            id={id}
            value={title}
            maxLength={LIMITS.aiTitleLength}
            onChange={(event) => setTitle(event.target.value)}
            className={FIELD}
          />
        )}
      </Field>
      <Field label="Summary">
        {(id) => (
          <textarea
            id={id}
            rows={4}
            value={summary}
            maxLength={LIMITS.aiSummaryLength}
            onChange={(event) => setSummary(event.target.value)}
            className={FIELD}
          />
        )}
      </Field>
      <Field label="Tags" hint={`Up to ${LIMITS.aiMaxTags}, separated by commas`}>
        {(id) => (
          <input
            id={id}
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            className={FIELD}
          />
        )}
      </Field>
      {renamed.map(({ id: fileId, name }) => (
        <Field key={fileId} label={`New name for ${name}`}>
          {(id) => (
            <div className="flex items-center gap-2">
              <input
                id={id}
                value={stems[fileId]}
                maxLength={LIMITS.aiNameLength}
                onChange={(event) => setStems({ ...stems, [fileId]: event.target.value })}
                className={FIELD}
              />
              <span className="text-muted-foreground">{splitExtension(name).extension}</span>
            </div>
          )}
        </Field>
      ))}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          Show to receivers
        </Button>
        <Button variant="outline" disabled={saving} onClick={onDiscard} type="button">
          Discard
        </Button>
      </div>
    </form>
  );
}
