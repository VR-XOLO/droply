import { cn } from 'cn';

/** A card shaped like the browser windows in the start page illustration. */
export function WindowCard({ title, aside, className, children }) {
  return (
    <section
      className={cn('overflow-hidden rounded-2xl border-2 border-foreground bg-card', className)}
    >
      <header className="flex items-center gap-2 border-b-2 border-foreground px-4 py-3">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-foreground" />
        <span aria-hidden="true" className="size-2.5 rounded-full bg-border" />
        <h2 className="ml-2 min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>
        {aside && <span className="shrink-0 text-sm text-muted-foreground">{aside}</span>}
      </header>
      {children}
    </section>
  );
}
