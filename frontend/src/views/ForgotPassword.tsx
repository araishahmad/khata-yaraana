import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { stagger } from '../lib/motion';
import { Button } from '../components/Button';
import { Field, FormError, TextInput, errorProps } from '../components/Form';
import { useToast } from '../components/Toast';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Matches the server's minimum gap between two codes for one account. */
const RESEND_SECONDS = 60;

const linkButton =
  'rounded font-bold text-ink underline decoration-brass decoration-2 underline-offset-4 transition-colors hover:text-brass-ink disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline';

function PasswordInput({
  show,
  onToggle,
  ...rest
}: { show: boolean; onToggle: () => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <div className="relative">
      <TextInput type={show ? 'text' : 'password'} className="pr-12" {...rest} />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
        className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-brass-soft hover:text-ink"
      >
        {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </div>
  );
}

/**
 * "Forgot password" flow, shown in place of the sign-in form.
 * Step 1: enter your email and we send a 6-digit code.
 * Step 2: enter the code and choose a new password.
 */
export function ForgotPassword({
  initialEmail,
  onBack,
  onDone,
}: {
  initialEmail: string;
  onBack: () => void;
  /** Called after the password was changed, with the email that was reset. */
  onDone: (email: string) => void;
}) {
  const notify = useToast();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const ids = { email: useId(), otp: useId(), password: useId(), confirm: useId() };
  const emailRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (step === 'email' ? emailRef : otpRef).current?.focus();
  }, [step]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const errors = {
    email: !EMAIL_PATTERN.test(email.trim()) ? 'Enter a valid email address' : null,
    otp: !/^\d{6}$/.test(otp) ? 'Enter the 6-digit code from your email' : null,
    password: password.length < 6 ? 'Use at least 6 characters' : null,
    confirm: confirm !== password ? 'Passwords don’t match' : null,
  };
  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : null);
  const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Please try again.');

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);
    if (errors.email) return;

    setBusy(true);
    try {
      await api.forgotPassword(email.trim());
      setCooldown(RESEND_SECONDS);
      setSubmitted(false);
      setStep('code');
    } catch (error) {
      setFormError(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setFormError(null);
    try {
      await api.forgotPassword(email.trim());
      setCooldown(RESEND_SECONDS);
      setOtp('');
      notify('If that email has an account, a new code is on its way.', 'info');
      otpRef.current?.focus();
    } catch (error) {
      setFormError(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);
    if (errors.otp || errors.password || errors.confirm) return;

    setBusy(true);
    try {
      await api.resetPassword({ email: email.trim(), otp, password });
      onDone(email.trim());
    } catch (error) {
      setFormError(messageOf(error));
      setBusy(false);
    }
  };

  const useAnotherEmail = () => {
    setStep('email');
    setOtp('');
    setPassword('');
    setConfirm('');
    setSubmitted(false);
    setFormError(null);
  };

  const isEmailStep = step === 'email';

  return (
    <>
      <div key={step}>
        <p className="eyebrow text-brass-ink rise-in" style={stagger(2)}>
          Reset password
        </p>
        <h2 className="heading mt-2 text-[2.1rem] text-ink rise-in sm:text-[2.6rem]" style={stagger(3)}>
          {isEmailStep ? 'Forgot your password?' : 'Check your email'}
        </h2>
        <p className="mb-8 mt-3 text-[0.95rem] leading-relaxed text-ink-muted rise-in" style={stagger(4)}>
          {isEmailStep ? (
            'Enter the email you signed up with and we’ll send you a 6-digit code.'
          ) : (
            <>
              If <span className="font-semibold text-ink break-all">{email.trim()}</span> has an account, we’ve sent a 6-digit code to it. The code expires in 10 minutes.
            </>
          )}
        </p>
      </div>

      {isEmailStep ? (
        <form onSubmit={sendCode} noValidate className="space-y-5 rise-in" style={stagger(5)}>
          <FormError message={formError} />
          <Field label="Email address" htmlFor={ids.email} error={shown('email')}>
            <TextInput
              ref={emailRef}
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
          <Button type="submit" size="lg" loading={busy} className="!mt-7 w-full">
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={resetPassword} noValidate className="space-y-5 rise-in" style={stagger(5)}>
          <FormError message={formError} />
          <Field label="6-digit code" htmlFor={ids.otp} error={shown('otp')}>
            <TextInput
              ref={otpRef}
              id={ids.otp}
              value={otp}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              className="text-center font-semibold tabular-nums tracking-[0.4em]"
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              {...errorProps(ids.otp, shown('otp'))}
            />
          </Field>
          <Field label="New password" htmlFor={ids.password} error={shown('password')} hint="At least 6 characters.">
            <PasswordInput
              id={ids.password}
              show={showPassword}
              onToggle={() => setShowPassword((value) => !value)}
              value={password}
              autoComplete="new-password"
              placeholder="Create a new password"
              onChange={(event) => setPassword(event.target.value)}
              {...errorProps(ids.password, shown('password'))}
            />
          </Field>
          <Field label="Confirm new password" htmlFor={ids.confirm} error={shown('confirm')}>
            <PasswordInput
              id={ids.confirm}
              show={showPassword}
              onToggle={() => setShowPassword((value) => !value)}
              value={confirm}
              autoComplete="new-password"
              placeholder="Re-enter the new password"
              onChange={(event) => setConfirm(event.target.value)}
              {...errorProps(ids.confirm, shown('confirm'))}
            />
          </Field>
          <Button type="submit" size="lg" loading={busy} className="!mt-7 w-full">
            Reset password
          </Button>
        </form>
      )}

      <div className="mt-6 space-y-3 text-center text-sm text-ink-muted">
        {!isEmailStep && (
          <p>
            Didn’t get it? Check your spam folder or{' '}
            <button type="button" onClick={resend} disabled={busy || cooldown > 0} className={linkButton}>
              {cooldown > 0 ? `resend in ${cooldown}s` : 'resend the code'}
            </button>
            {' · '}
            <button type="button" onClick={useAnotherEmail} className={linkButton}>
              use a different email
            </button>
          </p>
        )}
        <p>
          <button type="button" onClick={onBack} className={`${linkButton} inline-flex items-center gap-1.5`}>
            <ArrowLeft size={15} aria-hidden />
            Back to sign in
          </button>
        </p>
      </div>
    </>
  );
}
