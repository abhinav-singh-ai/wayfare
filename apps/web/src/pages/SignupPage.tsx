import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SignupInput, User } from '@wayfare/shared';
import { Button, Field, Input } from '@wayfare/ui';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Logo } from '../layouts/AppShell';
import { api, ApiError } from '../lib/api';
import { meKey, useMe } from '../lib/auth';

/** Only allow in-app paths as a post-signup destination. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/trips';
}

export function SignupPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const nextQuery = params.get('next') ? `?next=${encodeURIComponent(next)}` : '';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);

  const signup = useMutation({
    mutationFn: (input: SignupInput) => api.post<{ user: User }>('/auth/signup', input),
    onSuccess: ({ user }) => {
      qc.clear();
      qc.setQueryData(meKey, user);
      navigate(next, { replace: true });
    },
  });

  if (me && !signup.isSuccess) return <Navigate to={next} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    signup.mutate({ name, email, password });
  };

  const error = signup.error instanceof ApiError ? signup.error : null;
  const taken = error?.status === 409;
  const fields = error?.fields ?? {};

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
          <p className="font-display text-5xl leading-[1.05]">Your seat on the trip is waiting.</p>
          <p className="mt-4 text-white/80">Make an account in a few seconds, then plan days, split costs and pack together.</p>
        </div>
        <p className="relative text-xs font-bold uppercase tracking-[0.2em] text-white/70">Lisbon · Kyoto · Big Sur</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="font-display text-4xl">Create your account</h1>
          <p className="mt-1 text-sm text-muted">Free, and it takes under a minute.</p>
          {next.startsWith('/invite/') && (
            <p data-testid="invite-note" className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-sm font-medium text-accent">
              Log in or create an account to join the trip.
            </p>
          )}

          <form className="mt-8 space-y-4" onSubmit={submit} noValidate data-testid="signup-form">
            <Field label="Name" error={fields.name}>
              {(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" autoFocus />}
            </Field>
            <Field label="Email" error={taken ? 'An account with that email already exists.' : fields.email}>
              {(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}
            </Field>
            {taken && (
              <p className="-mt-2 text-sm">
                <Link to={`/login${nextQuery}`} className="font-semibold text-accent hover:underline" data-testid="login-instead">
                  Log in instead →
                </Link>
              </p>
            )}
            <Field label="Password" error={fields.password} hint="At least 8 characters.">
              {(p) => (
                <div className="relative">
                  <Input {...p} type={show ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" />
                  <button
                    type="button"
                    aria-label={show ? 'Hide password' : 'Show password'}
                    aria-pressed={show}
                    onClick={() => setShow((s) => !s)}
                    className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              )}
            </Field>
            {error && !taken && !Object.keys(fields).length && (
              <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
                {error.message}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" loading={signup.isPending}>
              Create account
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted">
            Already have an account?{' '}
            <Link to={`/login${nextQuery}`} className="font-semibold text-accent hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
