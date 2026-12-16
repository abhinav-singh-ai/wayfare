import { Avatar, IconButton } from '@wayfare/ui';
import { LogOut, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router';
import { useLogout, useUser } from '../lib/auth';

const THEME_KEY = 'wayfare-theme';

function readIsDark() {
  return document.documentElement.classList.contains('dark');
}

function useTheme() {
  const [dark, setDark] = useState(readIsDark);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Storage may be unavailable (private mode); the theme still applies for this page.
    }
    setDark(next);
  };
  return { dark, toggle };
}

export function Logo() {
  return (
    <Link to="/trips" className="group flex items-center gap-2" aria-label="Wayfare home">
      <svg viewBox="0 0 32 32" className="size-8 transition-transform group-hover:-rotate-6" aria-hidden>
        <rect width="32" height="32" rx="9" fill="var(--color-accent)" />
        <path d="M8 20c3-8 6-10 8-10s5 2 8 10" stroke="var(--color-paper)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="16" cy="22" r="2.2" fill="var(--color-paper)" />
      </svg>
      <span className="font-display text-2xl font-semibold tracking-tight">Wayfare</span>
    </Link>
  );
}

export function AppShell() {
  const user = useUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const theme = useTheme();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1" aria-label="Account">
            <Link to="/trips" className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink/80 hover:bg-sand/60 hover:text-ink">
              My trips
            </Link>
            <IconButton
              label={theme.dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="ml-1"
              onClick={theme.toggle}
              data-testid="theme-toggle"
            >
              {theme.dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </IconButton>
            <div className="ml-2 flex items-center gap-2 border-l border-line pl-3" data-testid="current-user">
              <Avatar name={user.name} color={user.avatarColor} size={30} />
              <span className="hidden text-sm font-semibold sm:inline">{user.name.split(' ')[0]}</span>
              <button
                type="button"
                aria-label="Log out"
                title="Log out"
                className="rounded-full p-2 text-muted hover:bg-sand/60 hover:text-ink"
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
