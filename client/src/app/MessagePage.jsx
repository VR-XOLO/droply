import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/** A full-page message with a way back to the start. */
export function MessagePage({ title, children, action }) {
  return (
    <div className="max-w-2xl">
      <title>{`${title} | Droply`}</title>
      <h1 className="text-4xl leading-none font-extrabold tracking-tight sm:text-6xl">{title}</h1>
      <p className="mt-5 max-w-[50ch] text-lg text-muted-foreground">{children}</p>
      <Button asChild size="lg" className="mt-8 h-12 px-7 text-base font-semibold">
        <Link to="/">{action}</Link>
      </Button>
    </div>
  );
}
