import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Check, SearchX, Ticket, UserPlus, Users } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAppData } from '../lib/store';
import { cx, firstName, plural } from '../lib/format';
import { formatInviteCode } from '../lib/invite';
import { href, type Route } from '../hooks/useHashRoute';
import type { InvitePreview } from '../lib/types';
import { PageBody, PageHero } from '../components/PageHero';
import { Button, ButtonLink } from '../components/Button';
import { Avatar, Card, EmptyState } from '../components/Display';
import { FormError, TextInput, errorProps } from '../components/Form';

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; invite: InvitePreview };

const NEW = '__new__';

export function JoinView({ code, navigate }: { code: string; navigate: (route: Route, options?: { replace?: boolean }) => void }) {
  const { user, joinGroup } = useAppData();
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    api
      .previewInvite(code)
      .then((invite) => !cancelled && setState({ status: 'ready', invite }))
      .catch((error) => !cancelled && setState({ status: 'error', message: error instanceof Error ? error.message : 'Something went wrong' }));
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (state.status === 'loading') {
    return (
      <>
        <PageHero eyebrow="Invitation" title="Opening invite…" navTitle="Join group" />
        <PageBody narrow>
          <div className="h-72 rounded-2xl skeleton" aria-busy="true" aria-label="Loading invite" />
        </PageBody>
      </>
    );
  }

  if (state.status === 'error') {
    return (
      <>
        <PageHero eyebrow="Invitation" title="Invite not found" navTitle="Join group" />
        <PageBody narrow>
          <Card className="reveal">
            <EmptyState icon={SearchX} title="This invite isn’t valid" action={<ButtonLink href={href({ name: 'dashboard' })}>Go to your groups</ButtonLink>}>
              {state.message} The link may have been reset by the group’s owner.
            </EmptyState>
          </Card>
        </PageBody>
      </>
    );
  }

  const { invite } = state;
  if (invite.alreadyJoined && invite.groupId) {
    return (
      <>
        <PageHero eyebrow="Invitation" title={invite.groupName} navTitle="Join group" />
        <PageBody narrow>
          <Card className="reveal">
            <EmptyState
              icon={Check}
              title="You’re already in this group"
              action={
                <ButtonLink href={href({ name: 'group', groupId: invite.groupId })} icon={ArrowRight} iconMotion="nudge">
                  Open group
                </ButtonLink>
              }
            >
              “{invite.groupName}” is already in your groups.
            </EmptyState>
          </Card>
        </PageBody>
      </>
    );
  }

  return <JoinForm code={code} invite={invite} userName={user.name} onJoin={joinGroup} navigate={navigate} />;
}

function JoinForm({
  code,
  invite,
  userName,
  onJoin,
  navigate,
}: {
  code: string;
  invite: InvitePreview;
  userName: string;
  onJoin: ReturnType<typeof useAppData>['joinGroup'];
  navigate: (route: Route, options?: { replace?: boolean }) => void;
}) {
  const members = useMemo(() => invite.members ?? [], [invite.members]);
  const mine = firstName(userName).toLowerCase();
  // Pre-select your own name if it's on the list and free; otherwise "add me".
  const [choice, setChoice] = useState(() => members.find((m) => m.available && m.name.toLowerCase() === mine)?.name ?? NEW);
  const [newName, setNewName] = useState(firstName(userName));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const radioName = useId();
  const newNameId = useId();
  const nameTaken = choice === NEW && members.some((m) => m.name.toLowerCase() === newName.trim().toLowerCase());
  const newNameError = choice === NEW && !newName.trim() ? 'Enter your name' : nameTaken ? 'That name is already a member: pick it from the list' : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || newNameError) return;
    setBusy(true);
    setError(null);
    try {
      const group = await onJoin(code, choice === NEW ? { newMember: newName.trim() } : { member: choice });
      navigate({ name: 'group', groupId: group.id }, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not join the group');
      setBusy(false);
    }
  };

  const option = (value: string, content: ReactNode, disabled = false) => {
    const active = choice === value;
    return (
      <label
        key={value}
        className={cx(
          'flex min-h-[3.5rem] items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-[background-color,border-color,box-shadow] duration-300',
          'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brass',
          disabled
            ? 'cursor-not-allowed border-line bg-ivory/60 text-ink-muted'
            : active
              ? 'cursor-pointer border-forest/50 bg-paper shadow-[0_4px_14px_-8px_rgb(22_53_47/0.35)]'
              : 'cursor-pointer border-line bg-ivory/70 hover:border-forest/30 hover:bg-ivory'
        )}
      >
        <input type="radio" name={radioName} value={value} checked={active} disabled={disabled} onChange={() => setChoice(value)} className="peer sr-only" />
        <span
          aria-hidden
          className={cx(
            'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
            active ? 'border-forest bg-forest' : 'border-line-strong bg-paper'
          )}
        >
          {active && <span className="size-2 rounded-full bg-paper animate-check" />}
        </span>
        {content}
      </label>
    );
  };

  return (
    <>
      <PageHero
        eyebrow="Invitation"
        title={`Join ${invite.groupName}`}
        navTitle="Join group"
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{invite.ownerName ? `${invite.ownerName} invited you` : 'You’ve been invited'}</span>
            <span aria-hidden className="text-paper/40">·</span>
            <span className="flex items-center gap-1.5">
              <Users size={16} aria-hidden /> {plural(invite.memberCount, 'member')}
            </span>
          </span>
        }
      />
      <PageBody narrow>
        <Card className="reveal p-5 sm:p-8">
          <form onSubmit={submit} noValidate className="space-y-6">
            <div>
              <h2 className="heading text-2xl text-ink">Who are you in this group?</h2>
              <p className="mt-1.5 text-[0.95rem] text-ink-muted">
                Pick your name so balances and settlements show up as yours, or add yourself as a new member.
              </p>
            </div>
            <FormError message={error} />

            <fieldset>
              <legend className="sr-only">Choose your member name</legend>
              <div className="space-y-2">
                {members.map((member) =>
                  option(
                    member.name,
                    <>
                      <Avatar name={member.name} size="sm" tone={member.available ? 'forest' : 'muted'} />
                      <span className="flex-1 truncate font-semibold">{member.name}</span>
                      {!member.available && <span className="shrink-0 text-[0.8rem] font-medium text-ink-muted">Already joined</span>}
                    </>,
                    !member.available
                  )
                )}
                {option(
                  NEW,
                  <>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brass-soft text-brass-ink">
                      <UserPlus size={17} aria-hidden />
                    </span>
                    <span className="flex-1 font-semibold">I’m not on the list, add me</span>
                  </>
                )}
              </div>
            </fieldset>

            {choice === NEW && (
              <div className="animate-fade-in">
                <label htmlFor={newNameId} className="mb-1.5 block text-sm font-semibold text-ink">
                  Your name in this group
                </label>
                <TextInput
                  id={newNameId}
                  value={newName}
                  maxLength={40}
                  onChange={(event) => setNewName(event.target.value)}
                  {...errorProps(newNameId, newNameError)}
                />
                {newNameError && (
                  <p id={`${newNameId}-error`} className="mt-1.5 text-sm text-danger">
                    {newNameError}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-[0.8rem] text-ink-muted">
                <Ticket size={14} aria-hidden /> Invite code {formatInviteCode(code)}
              </p>
              <Button type="submit" size="lg" icon={Check} loading={busy} disabled={Boolean(newNameError)}>
                Join group
              </Button>
            </div>
          </form>
        </Card>
      </PageBody>
    </>
  );
}
