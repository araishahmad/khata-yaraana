import { useState, type ReactNode } from 'react';
import { Check, HandCoins, Landmark, Pencil, ShieldCheck, Smartphone, Star } from 'lucide-react';
import { useAppData } from '../lib/store';
import { MAX_PAYMENT_METHODS, formatAccountNumber, numberLabel, payeeOf } from '../lib/payment';
import { formatMoney } from '../lib/format';
import type { Group, PaymentMethod, PaymentType, Transfer } from '../lib/types';
import { Button, IconButton } from './Button';
import { CopyButton } from './CopyButton';
import { ConfirmDialog, Modal, useDialogState } from './Dialog';
import { Card, EmptyState, Pill } from './Display';
import { PaymentMethodModal } from './PaymentMethodModal';

export const paymentIcon = (type: PaymentType) => (type === 'wallet' ? Smartphone : Landmark);

/** One bank account or wallet: who it belongs to and the number, easy to read and copy. */
export function PaymentMethodCard({
  method,
  preferred,
  copyable = true,
  action,
  footer,
}: {
  method: PaymentMethod;
  preferred?: boolean;
  /** Payers get a Copy button for the number; your own list doesn't need one. */
  copyable?: boolean;
  /** Top-right control, e.g. Edit. */
  action?: ReactNode;
  footer?: ReactNode;
}) {
  const Icon = paymentIcon(method.type);
  const label = numberLabel(method);
  return (
    <li className="rounded-xl border border-line bg-paper p-3.5 shadow-[0_1px_2px_rgb(22_53_47/0.05)] sm:p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brass-soft text-forest">
          <Icon size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink">
            <span className="min-w-0 break-words">{method.provider}</span>
            {preferred && (
              <Pill tone="brass">
                <Star size={11} aria-hidden className="fill-current" /> Preferred
              </Pill>
            )}
          </p>
          <p className="mt-0.5 break-words text-sm text-ink-muted">{method.accountTitle}</p>
        </div>
        {action}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-ivory/80 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.08em] text-ink-muted">{label}</p>
          <p className="font-mono text-[0.95rem] font-semibold text-ink [overflow-wrap:anywhere]">{formatAccountNumber(method)}</p>
        </div>
        {copyable && (
          <CopyButton
            text={method.accountNumber}
            label="Copy"
            doneLabel="Copied"
            variant="secondary"
            size="sm"
            aria-label={`Copy ${method.provider} ${label.toLowerCase()}`}
          />
        )}
      </div>
      {footer}
    </li>
  );
}

/**
 * Where to send money to a group member: their accounts and wallets (preferred
 * first), with copy buttons. With a `transfer`, it also shows the amount and
 * lets you record the payment once it's made.
 */
export function PayDetailsModal({
  group,
  member,
  transfer,
  onClose,
}: {
  group: Group;
  member: string;
  transfer?: Transfer;
  onClose: () => void;
}) {
  const { recordSettlement, withErrorToast } = useAppData();
  const { open, close, onExited } = useDialogState(onClose);
  const [confirming, setConfirming] = useState(false);
  const { person, methods } = payeeOf(group, member);
  const youPay = transfer && transfer.from === group.myMember;

  return (
    <>
      <Modal
        open={open}
        onRequestClose={close}
        onExited={onExited}
        size="md"
        title={transfer ? `Pay ${member}` : `${member}’s payment details`}
        description={group.name}
        footer={
          transfer ? (
            <>
              <Button variant="secondary" onClick={close}>
                Close
              </Button>
              <Button icon={Check} onClick={() => setConfirming(true)}>
                Mark as paid
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={close} className="col-span-full">
              Close
            </Button>
          )
        }
      >
        {transfer && (
          <section className="mb-6 rounded-2xl border border-brass/40 bg-brass-soft/60 px-4 py-4 text-center">
            <p className="text-sm text-ink-muted">
              {youPay ? 'You owe' : `${transfer.from} owes`} <span className="font-semibold text-ink">{member}</span>
            </p>
            <p className="mt-1 text-[2rem] font-bold leading-tight tracking-tight text-ink tabular-nums">{formatMoney(transfer.amount)}</p>
            <CopyButton
              text={transfer.amount.toFixed(2)}
              label="Copy amount"
              doneLabel="Amount copied"
              variant="ghost"
              size="sm"
              className="mt-1"
            />
          </section>
        )}

        {methods.length > 0 ? (
          <>
            <h3 className="mb-3 text-sm font-semibold text-ink">
              {methods.length > 1 ? `Send it to any of ${member}’s accounts` : `Send it to ${member}’s account`}
            </h3>
            <ul className="space-y-3">
              {methods.map((method, index) => (
                <PaymentMethodCard key={method.id} method={method} preferred={index === 0 && methods.length > 1} />
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 text-[0.8rem] leading-snug text-ink-muted">
              <ShieldCheck size={15} className="mt-px shrink-0 text-positive" aria-hidden />
              {/* Names in a group are only labels, so say which account these came from. */}
              <span>
                {person && (
                  <>
                    Added by <span className="font-semibold text-ink">{person.name}</span>.{' '}
                  </>
                )}
                Check that the account title matches before you send.
                {transfer && ' Then come back and mark it as paid, so everyone’s balances update.'}
              </span>
            </p>
          </>
        ) : (
          <EmptyState compact icon={Landmark} title="No payment details yet">
            {person
              ? `${member} hasn’t added a bank account or wallet yet. Ask them to add one in their profile.`
              : `${member} isn’t on KhataYaarana, so there are no payment details to show. Share the group with them so they can join and add theirs.`}
          </EmptyState>
        )}
      </Modal>

      {confirming && transfer && (
        <ConfirmDialog
          tone="primary"
          icon={HandCoins}
          title="Record this payment?"
          confirmLabel="Record payment"
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            withErrorToast(async () => {
              await recordSettlement(group.id, transfer);
              close();
            })
          }
        >
          Confirm that <strong className="text-ink">{transfer.from}</strong> has paid <strong className="text-ink">{transfer.to}</strong>{' '}
          <strong className="text-positive">{formatMoney(transfer.amount)}</strong>.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Profile: your bank accounts and wallets, which your group mates see when they owe you. */
export function PaymentDetailsSection() {
  const { user, updatePaymentMethods, withErrorToast } = useAppData();
  const [editor, setEditor] = useState<{ method?: PaymentMethod; type: PaymentType } | null>(null);
  const methods = user.paymentMethods;
  const full = methods.length >= MAX_PAYMENT_METHODS;

  const makePreferred = (method: PaymentMethod) =>
    withErrorToast(() =>
      updatePaymentMethods([method, ...methods.filter((m) => m.id !== method.id)], `${method.provider} is now your preferred account`)
    ).catch(() => {});

  return (
    <Card className="mt-6 p-6 reveal sm:p-10">
      <h2 className="heading flex items-center gap-3 text-2xl text-ink">
        <span className="flex size-9 items-center justify-center rounded-lg bg-brass-soft text-brass-ink">
          <Landmark size={18} aria-hidden />
        </span>
        Payment details
      </h2>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-muted">
        When someone owes you, they see these next to <span className="font-semibold text-ink">Settle up</span>, so they know where
        to send the money. Only people in your groups can see them.
      </p>

      {methods.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {methods.map((method, index) => (
            <PaymentMethodCard
              key={method.id}
              method={method}
              preferred={index === 0 && methods.length > 1}
              copyable={false}
              action={
                <IconButton
                  label={`Edit ${method.provider}`}
                  icon={Pencil}
                  onClick={() => setEditor({ method, type: method.type })}
                  className="-mr-1.5 -mt-1"
                />
              }
              footer={
                index > 0 && (
                  <Button variant="ghost" size="sm" icon={Star} className="-mb-1 -ml-2 mt-2" onClick={() => makePreferred(method)}>
                    Make preferred
                  </Button>
                )
              }
            />
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-2xl border border-dashed border-line-strong">
          <EmptyState compact icon={Landmark} title="No payment details yet">
            Add your bank account or JazzCash / Easypaisa number so friends know where to pay you.
          </EmptyState>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
        <Button variant="secondary" icon={Landmark} disabled={full} onClick={() => setEditor({ type: 'bank' })}>
          Add bank account
        </Button>
        <Button variant="secondary" icon={Smartphone} disabled={full} onClick={() => setEditor({ type: 'wallet' })}>
          Add mobile wallet
        </Button>
      </div>
      {full && <p className="mt-2 text-[0.8rem] text-ink-muted">You can add up to {MAX_PAYMENT_METHODS}. Remove one to add another.</p>}

      {editor && <PaymentMethodModal method={editor.method} initialType={editor.type} onClose={() => setEditor(null)} />}
    </Card>
  );
}
