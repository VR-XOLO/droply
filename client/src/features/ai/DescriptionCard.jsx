import { Sparkles } from 'lucide-react';

/** What a receiver sees above the files. React shows all of it as plain text. */
export function DescriptionCard({ title, summary, tags, names }) {
  return (
    <section className="mt-8 rounded-2xl bg-card p-5">
      {title && <h2 className="text-2xl font-bold break-words">{title}</h2>}
      {summary && <p className="mt-2 break-words">{summary}</p>}
      {tags.length > 0 && (
        <ul aria-label="Tags" className="mt-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag} className="rounded-full bg-secondary px-3 py-1 text-sm break-all">
              {tag}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground first:mt-0">
        <Sparkles aria-hidden="true" className="size-4 shrink-0" />
        <span>
          Written with AI and checked by the sender.
          {names.length > 0 && ' Some files were renamed too.'}
        </span>
      </p>
    </section>
  );
}
