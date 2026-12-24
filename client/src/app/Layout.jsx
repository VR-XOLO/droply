import { Link, Outlet } from 'react-router';
import { ThemeToggle } from '@/app/ThemeToggle';

export function Layout() {
  return (
    <div className="mx-auto flex min-h-svh max-w-6xl flex-col px-5 sm:px-8">
      <a
        href="#main"
        className="sr-only rounded-md bg-card px-4 py-2 focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10"
      >
        Skip to content
      </a>
      <header className="flex items-center justify-between py-5">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-md font-display text-2xl font-bold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <img src="/favicon.svg" alt="" className="size-7" />
          Droply
        </Link>
        <ThemeToggle />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="flex flex-1 flex-col justify-center py-10 outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
