import { Button, Field, Input } from '@wayfare/ui';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Logo } from '../layouts/AppShell';
import { ApiError } from '../lib/api';
import { useLogin, useMe } from '../lib/auth';

const DEMO_ACCOUNTS = [
  { email: 'maya@wayfare.dev', name: 'Maya', note: 'owns Lisbon & Kyoto' },
  { email: 'leo@wayfare.dev', name: 'Leo', note: 'editor, owns Big Sur' },
  { email: 'sam@wayfare.dev', name: 'Sam', note: 'viewer on Lisbon' },
];

export function LoginPage() {
  const { data: me } = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/trips';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (me) return <Navigate to={next} replace />;

  const submit = (e?: FormEvent, creds = { email, password }) => {
    e?.preventDefault();
    login.mutate(creds, { onSuccess: () => navigate(next, { replace: true }) });
  };

  const error = login.error instanceof ApiError ? login.error : null;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-accent p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <svg className="absolute inset-0 h-full w-full opacity-15" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
          {Array.from({ length: 22 }, (_, i) => (
            <path key={i} d={`M-50 ${40 + i * 36} C 150 ${i * 30}, 250 ${120 + i * 34}, 380 ${60 + i * 35} S 560 ${i * 33}, 700 ${90 + i * 34}`} fill="none" stroke="white" />
          ))}
        </svg>
        <span className="relative font-display text-3xl font-semibold">Wayfare</span>
        <div className="relative max-w-md">
          <p className="font-display text-5xl leading-[1.05]">Plan the trip together. Settle up after.</p>
          <p className="mt-4 text-white/80">Days on a board, stops on a map, who-owes-whom done to the cent, and a packing list nobody forgets.</p>
        </div>
        <p className="relative text-xs font-bold uppercase tracking-[0.2em] text-white/70">Lisbon · Kyoto · Big Sur</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="font-display text-4xl">Welcome back</h1>
          <p className="mt-1 text-sm text-muted">Log in to see your trips.</p>
          {next.startsWith('/invite/') && (
            <p data-testid="invite-note" className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-sm font-medium text-accent">
              Log in or create an account to join the trip.
            </p>
          )}

          <form className="mt-8 space-y-4" onSubmit={submit} noValidate>
            <Field label="Email" error={error?.fields.email}>
              {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}
            </Field>
            <Field label="Password" error={error?.fields.password}>
              {(p) => <Input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
            </Field>
            {error && !Object.keys(error.fields).length && (
              <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
                {error.message}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" loading={login.isPending}>
              Log in
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted">
            New to Wayfare?{' '}
            <Link to={params.get('next') ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="font-semibold text-accent hover:underline" data-testid="signup-link">
              Create an account
            </Link>
          </p>

          <section className="mt-10" aria-labelledby="demo-heading">
            <h2 id="demo-heading" className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              Demo accounts · password wayfare123
            </h2>
            <ul className="mt-3 space-y-2">
              {DEMO_ACCOUNTS.map((a) => (
                <li key={a.email}>
                  <button
                    type="button"
                    data-testid={`demo-login-${a.name.toLowerCase()}`}
                    className="flex w-full items-center justify-between rounded-xl border border-line bg-card px-3 py-2 text-left text-sm hover:border-ink/30"
                    onClick={() => submit(undefined, { email: a.email, password: 'wayfare123' })}
                  >
                    <span>
                      <span className="font-semibold">{a.name}</span> <span className="text-muted">— {a.note}</span>
                    </span>
                    <span className="text-xs font-semibold text-accent">Log in →</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
