import { useEffect, useState } from 'react';
import { Check, Copy, Link2, LogOut, MessageCircle, RefreshCw, Share2, UserMinus, type LucideIcon } from 'lucide-react';
import { useAppData } from '../lib/store';
import { cx } from '../lib/format';
import { copyText, formatInviteCode, inviteLink, inviteMessage } from '../lib/invite';
import type { Group, Person } from '../lib/types';
import { Button, IconButton, buttonClasses } from './Button';
import { ConfirmDialog, Modal, useDialogState } from './Dialog';
import { Avatar, Pill } from './Display';

type Confirm = { type: 'reset' } | { type: 'leave' } | { type: 'remove'; person: Person } | null;

/** Copies `text`; the label briefly turns into a tick and `doneLabel`. */
function CopyButton({
  text,
  label,
  doneLabel,
  icon = Copy,
  variant = 'primary',
  size = 'md',
  className,
}: {
  text: string;
  label: string;
  doneLabel: string;
  icon?: LucideIcon;
  variant?: 'primary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <Button variant={variant} size={size} icon={copied ? Check : icon} onClick={async () => setCopied(await copyText(text))} className={className}>
      <span aria-live="polite">{copied ? doneLabel : label}</span>
    </Button>
  );
}

export function ShareGroupModal({ group, onClose, onLeft }: { group: Group; onClose: () => void; onLeft: () => void }) {
  const { user, resetInviteCode, removePerson, leaveGroup, withErrorToast } = useAppData();
  const { open, close, onExited } = useDialogState(onClose);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const isOwner = group.role === 'owner';
  const code = group.inviteCode ?? '';
  const link = code ? inviteLink(code) : '';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const nativeShare = async () => {
    try {
      await navigator.share({ title: `Join ${group.name} on KhataYaarana`, text: inviteMessage(group.name, code), url: link });
    } catch {
      // the person closed the share sheet
    }
  };

  return (
    <>
      <Modal open={open} onRequestClose={close} onExited={onExited} size="md" title="Share group" description={group.name}>
        <div className="space-y-7 pb-[env(safe-area-inset-bottom)]">
          {/* The code, like a ticket */}
          <section className="rounded-2xl border border-dashed border-brass/55 bg-brass-soft/45 px-5 pb-3 pt-5 text-center">
            <p className="eyebrow text-brass-ink">Invite code</p>
            <p
              className="mt-2.5 font-mono text-[2rem] font-bold leading-none tracking-[0.16em] text-ink tabular-nums sm:text-[2.25rem]"
              aria-label={`Invite code ${code.split('').join(' ')}`}
            >
              {formatInviteCode(code)}
            </p>
            <div className="mt-3 flex items-center justify-center gap-1">
              <CopyButton text={formatInviteCode(code)} label="Copy code" doneLabel="Copied" variant="ghost" size="sm" />
              {isOwner && (
                <>
                  <span aria-hidden className="h-4 w-px bg-brass/35" />
                  <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => setConfirm({ type: 'reset' })}>
                    Reset
                  </Button>
                </>
              )}
            </div>
          </section>

          {/* Ways to send it */}
          <section className="space-y-2.5">
            <CopyButton text={link} label="Copy invite link" doneLabel="Link copied" icon={Link2} size="lg" className="w-full" />
            <div className={cx('grid gap-2.5', canNativeShare ? 'grid-cols-2' : 'grid-cols-1')}>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(inviteMessage(group.name, code))}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on WhatsApp"
                className={buttonClasses('secondary', 'md', 'w-full')}
              >
                <MessageCircle size={18} aria-hidden className="text-[#1f8f55]" />
                WhatsApp
              </a>
              {canNativeShare && (
                <Button variant="secondary" icon={Share2} onClick={nativeShare} className="w-full">
                  Share via…
                </Button>
              )}
            </div>
          </section>

          {/* Who can open the group */}
          <section>
            <h3 className="flex items-baseline justify-between text-sm font-semibold text-ink">
              People with access
              <span className="font-medium tabular-nums text-ink-muted">{group.people.length}</span>
            </h3>
            <ul className="mt-1 divide-y divide-line">
              {group.people.map((person) => (
                <li key={person.userId} className="flex min-h-[3.75rem] items-center gap-3 py-2.5">
                  <Avatar name={person.name || '?'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold text-ink">
                      <span className="truncate">{person.name || 'Unknown'}</span>
                      {person.userId === user.id && <Pill tone="neutral">You</Pill>}
                    </p>
                    {person.member && <p className="truncate text-[0.8rem] text-ink-muted">as {person.member}</p>}
                  </div>
                  {person.role === 'owner' ? (
                    <span className="shrink-0 text-[0.8rem] font-semibold text-brass-ink">Owner</span>
                  ) : (
                    isOwner && (
                      <IconButton label={`Remove ${person.name}`} icon={UserMinus} tone="danger" onClick={() => setConfirm({ type: 'remove', person })} />
                    )
                  )}
                </li>
              ))}
            </ul>
            {!isOwner && (
              <Button variant="dangerGhost" size="sm" icon={LogOut} className="-ml-3.5 mt-1" onClick={() => setConfirm({ type: 'leave' })}>
                Leave group
              </Button>
            )}
          </section>
        </div>
      </Modal>

      {confirm?.type === 'reset' && (
        <ConfirmDialog
          tone="primary"
          icon={RefreshCw}
          title="Reset the invite link?"
          confirmLabel="Reset link"
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => resetInviteCode(group.id))}
        >
          The current link and code will stop working. People who already joined keep their access.
        </ConfirmDialog>
      )}
      {confirm?.type === 'remove' && (
        <ConfirmDialog
          title={`Remove ${confirm.person.name}?`}
          confirmLabel="Remove"
          icon={UserMinus}
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => removePerson(group.id, confirm.person.userId))}
        >
          They’ll no longer be able to open “{group.name}”. Their member name and expenses stay in the group.
        </ConfirmDialog>
      )}
      {confirm?.type === 'leave' && (
        <ConfirmDialog
          title="Leave this group?"
          confirmLabel="Leave group"
          icon={LogOut}
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => leaveGroup(group.id, onLeft))}
        >
          You’ll stop seeing “{group.name}”. Expenses stay in the group; you can rejoin with an invite link.
        </ConfirmDialog>
      )}
    </>
  );
}
