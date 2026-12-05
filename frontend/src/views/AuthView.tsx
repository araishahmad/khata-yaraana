import { useId, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Ticket } from 'lucide-react';
import { api } from '../lib/api';
import type { InvitePreview, User } from '../lib/types';
import { BrandLockup } from '../components/Brand';
import { HeroBackdrop } from '../components/PageHero';
import { stagger } from '../lib/motion';
import { Button } from '../components/Button';
import { Field, FormError, TextInput, errorProps } from '../components/Form';
import { useToast } from '../components/Toast';
import { ForgotPassword } from './ForgotPassword';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthView({
  onAuthenticated,
  invite,
}: {
  onAuthenticated: (token: string, user: User) => Promise<void>;
  /** Set when the visitor opened a group invite link. */
  invite?: InvitePreview | null;
}) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const notify = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const ids = { name: useId(), email: useId(), password: useId() };
  const isSignup = mode === 'signup';

  const errors = {
    name: isSignup && !name.trim() ? 'Enter your name' : null,
    email: !EMAIL_PATTERN.test(email.trim()) ? 'Enter a valid email address' : null,
    password: !password
      ? 'Enter your password'
      : isSignup && password.length < 6
        ? 'Use at least 6 characters'
        : null,
  };
  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  const switchMode = () => {
    setMode(isSignup ? 'signin' : 'signup');
    setSubmitted(false);
    setFormError(null);
  };

  const startReset = () => {
    setMode('forgot');
    setSubmitted(false);
    setFormError(null);
  };

  /** The password was reset: back to sign-in with the email filled in. */
  const finishReset = (resetEmail: string) => {
    setEmail(resetEmail);
    setPassword('');
    setShowPassword(false);
    setSubmitted(false);
    setFormError(null);
    setMode('signin');
    notify('Password updated. Sign in with your new password.');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      const result = isSignup
        ? await api.signup({ name: name.trim(), email: email.trim(), password })
        : await api.login({ email: email.trim(), password });
      await onAuthenticated(result.token, result.user);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-forest md:p-6">
      <HeroBackdrop />
      <div className="grid w-full max-w-[1120px] overflow-hidden bg-paper animate-dialog-in md:min-h-[min(720px,calc(100dvh-3rem))] grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:rounded-3xl md:border md:border-brass/45 md:shadow-[0_40px_100px_-20px_rgb(4_18_15/0.6)]">
        <section className="relative isolate flex flex-col overflow-hidden border-brass/40 bg-forest px-6 py-8 text-paper sm:px-10 md:border-r md:p-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute -right-24 -top-24 size-96 rounded-full bg-[radial-gradient(circle,rgb(195_151_90/0.3),transparent_62%)] animate-float" />
            <div className="absolute -bottom-40 -left-24 size-80 rounded-full border border-brass/25 animate-float-slow" />
            <div className="grain absolute inset-0 opacity-[0.07] mix-blend-overlay" />
          </div>
          <div className="rise-in" style={stagger(0)}>
            <BrandLockup light />
          </div>
          <div className="my-10 max-w-md md:my-auto">
            <p className="eyebrow text-brass-light rise-in" style={stagger(1)}>
              Shared finances, simplified
            </p>
            <h1 className="heading mt-4 text-[2.6rem] leading-[1] rise-in sm:text-5xl md:text-[clamp(2.8rem,5vw,4.6rem)]" style={stagger(2)}>
              Good accounts make better company.
            </h1>
            <p className="mt-6 hidden max-w-sm text-[1.02rem] leading-relaxed text-paper/80 rise-in md:block" style={stagger(3)}>
              Bring every shared expense, balance and settlement into one calm, considered workspace.
            </p>
          </div>
          <ul className="hidden flex-wrap gap-x-6 gap-y-3 border-t border-paper/15 pt-6 text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-paper/80 rise-in md:flex" style={stagger(4)}>
            <li>Clear balances</li>
            <li>Considered insights</li>
            <li>Effortless settlements</li>
          </ul>
        </section>

        <section className="flex items-center justify-center px-6 py-10 sm:px-10 md:p-16">
          <div className="w-full max-w-[390px]">
            {invite && (
              <div role="status" className="mb-7 flex items-start gap-3 rounded-2xl border border-brass/35 bg-brass-soft/70 p-4 animate-dialog-in">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest text-paper">
                  <Ticket size={18} aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">You’re invited to join “{invite.groupName}”</p>
                  <p className="mt-0.5 text-[0.85rem] leading-relaxed text-ink-muted">
                    {invite.ownerName ? `${invite.ownerName} shared this group with you. ` : ''}Sign in, or create an account, to join.
                  </p>
                </div>
              </div>
            )}
            {mode === 'forgot' ? (
              <ForgotPassword initialEmail={email} onBack={() => setMode('signin')} onDone={finishReset} />
            ) : (
              <>
                {/* Re-keyed on mode so only the heading text replays its entrance when switching. */}
                <div key={mode}>
                  <p className="eyebrow text-brass-ink rise-in" style={stagger(2)}>
                    {isSignup ? 'Get started' : 'Welcome back'}
                  </p>
                  <h2 className="heading mt-2 text-[2.1rem] text-ink rise-in sm:text-[2.6rem]" style={stagger(3)}>
                    {isSignup ? 'Create your account' : 'Sign in to KhataYaarana'}
                  </h2>
                  <p className="mb-8 mt-3 text-[0.95rem] leading-relaxed text-ink-muted rise-in" style={stagger(4)}>
                    {isSignup ? 'Create an account to start sharing expenses.' : 'Enter your details to continue to your workspace.'}
                  </p>
                </div>

                <form onSubmit={submit} noValidate className="space-y-5 rise-in" style={stagger(5)}>
                  <FormError message={formError} />

                  {isSignup && (
                    <Field label="Full name" htmlFor={ids.name} error={shown('name')} className="animate-dialog-in">
                      <TextInput
                        id={ids.name}
                        value={name}
                        autoComplete="name"
                        maxLength={60}
                        placeholder="Your full name"
                        onChange={(event) => setName(event.target.value)}
                        {...errorProps(ids.name, shown('name'))}
                      />
                    </Field>
                  )}

                  <Field label="Email address" htmlFor={ids.email} error={shown('email')}>
                    <TextInput
                      id={ids.email}
                      type="email"
                      value={email}
                      autoComplete="email"
                      inputMode="email"
                      placeholder="name@example.com"
                      onChange={(event) => setEmail(event.target.value)}
                      {...errorProps(ids.email, shown('email'))}
                    />
                  </Field>

                  <Field
                    label="Password"
                    htmlFor={ids.password}
                    error={shown('password')}
                    hint={isSignup ? 'At least 6 characters.' : undefined}
                  >
                    <div className="relative">
                      <TextInput
                        id={ids.password}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        autoComplete={isSignup ? 'new-password' : 'current-password'}
                        placeholder={isSignup ? 'Create a password' : 'Enter your password'}
                        className="pr-12"
                        onChange={(event) => setPassword(event.target.value)}
                        {...errorProps(ids.password, shown('password'))}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-brass-soft hover:text-ink"
                      >
                        {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                      </button>
                    </div>
                  </Field>

                  {!isSignup && (
                    <div className="!mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={startReset}
                        className="-my-1.5 rounded px-0.5 py-1.5 text-[0.85rem] font-semibold text-ink-muted underline decoration-brass decoration-2 underline-offset-4 transition-colors hover:text-brass-ink"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  <Button type="submit" size="lg" loading={busy} className="!mt-7 w-full">
                    {isSignup ? 'Create account' : 'Sign in'}
                  </Button>
                </form>

                <p className="mt-6 text-center text-sm text-ink-muted">
                  {isSignup ? 'Already have an account?' : 'New to KhataYaarana?'}{' '}
                  <button
                    type="button"
                    onClick={switchMode}
                    className="rounded font-bold text-ink underline decoration-brass decoration-2 underline-offset-4 transition-colors hover:text-brass-ink"
                  >
                    {isSignup ? 'Sign in' : 'Create an account'}
                  </button>
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
