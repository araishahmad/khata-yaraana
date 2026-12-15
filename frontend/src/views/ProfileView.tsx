import { useId, useState, type FormEvent } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { useAppData } from '../lib/store';
import { PageBody, PageHero } from '../components/PageHero';
import { Button } from '../components/Button';
import { Avatar, Card } from '../components/Display';
import { Field, FormError, TextInput, errorProps } from '../components/Form';
import { PaymentDetailsSection } from '../components/PaymentDetails';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ProfileView() {
  const { user, updateProfile, logout } = useAppData();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const ids = { name: useId(), email: useId(), current: useId(), next: useId() };

  const dirty = name.trim() !== user.name || email.trim().toLowerCase() !== user.email || newPassword.length > 0;
  const errors = {
    name: !name.trim() ? 'Enter your name' : null,
    email: !EMAIL_PATTERN.test(email.trim()) ? 'Enter a valid email address' : null,
    next: newPassword && newPassword.length < 6 ? 'Use at least 6 characters' : null,
    current: newPassword && !currentPassword ? 'Enter your current password to change it' : null,
  };
  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setFormError(null);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      const updated = await updateProfile({
        name: name.trim(),
        email: email.trim(),
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      setName(updated.name);
      setEmail(updated.email);
      setCurrentPassword('');
      setNewPassword('');
      setSubmitted(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save your profile');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Account"
        title="Profile settings"
        subtitle="Manage your account, payment details and password."
      />

      <PageBody narrow>
        <Card className="p-6 reveal sm:p-10">
          <div className="mb-8 flex items-center gap-5 border-b border-line pb-8">
            <Avatar name={name || user.name} size="lg" />
            <div className="min-w-0">
              <h2 className="heading truncate text-2xl text-ink sm:text-3xl">{name.trim() || 'Your profile'}</h2>
              <p className="truncate text-ink-muted">{email}</p>
            </div>
          </div>

          <form onSubmit={submit} noValidate className="space-y-5">
            <FormError message={formError} />

            <Field label="Full name" htmlFor={ids.name} error={shown('name')}>
              <TextInput
                id={ids.name}
                value={name}
                maxLength={60}
                autoComplete="name"
                onChange={(event) => setName(event.target.value)}
                {...errorProps(ids.name, shown('name'))}
              />
            </Field>

            <Field label="Email address" htmlFor={ids.email} error={shown('email')}>
              <TextInput
                id={ids.email}
                type="email"
                value={email}
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                {...errorProps(ids.email, shown('email'))}
              />
            </Field>

            <fieldset className="rounded-xl border border-line bg-ivory/50 p-4 sm:p-5">
              <legend className="flex items-center gap-2 px-1 text-sm font-bold text-ink">
                <KeyRound size={15} className="text-brass-ink" aria-hidden /> Change password
              </legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="New password" htmlFor={ids.next} error={shown('next')} hint="Leave blank to keep your current one.">
                  <TextInput
                    id={ids.next}
                    type="password"
                    value={newPassword}
                    autoComplete="new-password"
                    onChange={(event) => setNewPassword(event.target.value)}
                    {...errorProps(ids.next, shown('next'))}
                  />
                </Field>
                <Field label="Current password" htmlFor={ids.current} error={shown('current')}>
                  <TextInput
                    id={ids.current}
                    type="password"
                    value={currentPassword}
                    autoComplete="current-password"
                    disabled={!newPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    {...errorProps(ids.current, shown('current'))}
                  />
                </Field>
              </div>
            </fieldset>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-muted">{dirty ? 'You have unsaved changes.' : 'Everything is saved.'}</p>
              <Button type="submit" size="lg" loading={busy} disabled={!dirty}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>

        <PaymentDetailsSection />

        <Card className="mt-6 flex flex-col gap-4 p-6 reveal sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="heading text-xl text-ink">Sign out</h2>
            <p className="mt-1 text-sm text-ink-muted">You can sign back in any time with your email and password.</p>
          </div>
          <Button variant="secondary" icon={LogOut} onClick={logout}>
            Sign out
          </Button>
        </Card>
      </PageBody>
    </>
  );
}
