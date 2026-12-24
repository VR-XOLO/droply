import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

// The first theme is chosen in public/theme-init.js, before React loads.
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('droply-theme', next ? 'dark' : 'light');
    } catch {
      // Storage can be blocked. The choice then lasts until the page reloads.
    }
    setDark(next);
  }

  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <Button variant="ghost" size="icon-lg" onClick={toggle} aria-label={label} title={label}>
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </Button>
  );
}
