import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChartColumn,
  Check,
  ChevronRight,
  CircleCheck,
  HandCoins,
  History,
  Pencil,
  Plus,
  Receipt,
  Scale,
  Share2,
  Trash2,
  Undo2,
  Users,
  Wallet,
  Landmark,
} from 'lucide-react';
import { useAppData } from '../lib/store';
import { computeBalances, suggestTransfers, sumAmounts } from '../lib/ledger';
import { CATEGORY_ICONS } from '../lib/categories';
import { formatDate, formatMoney, formatSignedMoney, plural } from '../lib/format';
import { maskedNumber, payeeOf } from '../lib/payment';

import { href } from '../hooks/useHashRoute';
import type { Expense, Group, Settlement, Transfer } from '../lib/types';
import { PageBody, PageHero } from '../components/PageHero';
import { Button, IconButton } from '../components/Button';
import { Avatar, Card, CardHeader, EmptyState, Pill, StatCard } from '../components/Display';
import { ConfirmDialog } from '../components/Dialog';
import { ExpenseFormModal } from '../components/ExpenseFormModal';
import { GroupFormModal } from '../components/GroupFormModal';
import { ShareGroupModal } from '../components/ShareGroupModal';
import { PayDetailsModal, paymentIcon } from '../components/PaymentDetails';
import type { HeroAction } from '../components/PageHero';

type Editor = { type: 'addExpense' } | { type: 'editExpense'; expense: Expense } | { type: 'editGroup' } | { type: 'share' } | null;
type Confirm =
  | { type: 'deleteExpense'; expense: Expense }
  | { type: 'settle'; transfer: Transfer }
  | { type: 'undo'; settlement: Settlement }
  | null;

export function GroupView({ group, onDeleted }: { group: Group; onDeleted: () => void }) {
  const { user, expenses: allExpenses, settlements: allSettlements, deleteExpense, recordSettlement, undoSettlement, withErrorToast } =
    useAppData();
  const [editor, setEditor] = useState<Editor>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  // Where to send money: a member's payment details, for a suggested payment or on their own.
  const [paying, setPaying] = useState<{ member: string; transfer?: Transfer } | null>(null);

  const expenses = useMemo(
    () =>
      allExpenses
        .filter((e) => e.groupId === group.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [allExpenses, group.id]
  );
  const settlements = useMemo(
    () => allSettlements.filter((s) => s.groupId === group.id).sort((a, b) => b.settledAt.localeCompare(a.settledAt)),
    [allSettlements, group.id]
  );
  const balances = useMemo(() => computeBalances(group.members, expenses, settlements), [group.members, expenses, settlements]);
  const transfers = useMemo(() => suggestTransfers(balances), [balances]);
  const total = sumAmounts(expenses);
  const paidByMember = (member: string) => sumAmounts(expenses.filter((e) => e.paidBy === member));
  const isOwner = group.role === 'owner';
  const others = group.people.length - 1;
  const YouPill = ({ member }: { member: string }) =>
    member === group.myMember ? <Pill tone="neutral" className="ml-2 shrink-0 align-middle">You</Pill> : null;

  const actions: HeroAction[] = [
    { label: 'Group analytics', shortLabel: 'Analytics', icon: ChartColumn, href: href({ name: 'analytics', groupId: group.id }), iconMotion: 'lift' },
    { label: 'Share', icon: Share2, onClick: () => setEditor({ type: 'share' }), iconMotion: 'lift', hideInBarOnPhone: true },
    ...(isOwner
      ? [{ label: 'Edit group', shortLabel: 'Edit', icon: Pencil, onClick: () => setEditor({ type: 'editGroup' }), iconMotion: 'lift', hideInBarOnPhone: true } as HeroAction]
      : []),
    // In the compact bar on phones this reads "+ Expense", so it isn't confused with the tab bar's "New group" +.
    { label: 'Add expense', shortLabel: 'Expense', icon: Plus, onClick: () => setEditor({ type: 'addExpense' }), primary: true, iconMotion: 'rotate' },
  ];

  return (
    <>
      <PageHero
        breadcrumbs={[{ label: 'Groups', href: href({ name: 'dashboard' }) }, { label: group.name }]}
        title={group.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="flex items-center gap-2">
              <Users size={17} aria-hidden /> {plural(group.members.length, 'member')}
            </span>
            {isOwner ? (
              others > 0 && (
                <>
                  <span aria-hidden className="text-paper/40">·</span>
                  <span>Shared with {plural(others, 'person', 'people')}</span>
                </>
              )
            ) : (
              <>
                <span aria-hidden className="text-paper/40">·</span>
                <span>Owned by {group.owner.name}</span>
              </>
            )}
          </span>
        }
        actions={actions}
      />

      <PageBody>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6">
          <div className="col-span-2 reveal sm:col-span-1">
            <StatCard icon={Wallet} label="Total spent" value={total} format={formatMoney} />
          </div>
          <div className="reveal">
            <StatCard
              icon={Users}
              label="Per person"
              value={group.members.length ? total / group.members.length : 0}
              format={formatMoney}
              hint={`Average across ${plural(group.members.length, 'member')}`}
            />
          </div>
          <div className="reveal">
            <StatCard icon={Receipt} label="Expenses" value={expenses.length} format={(n) => String(Math.round(n))} />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-3">
          <Card className="p-5 reveal sm:p-6">
            <CardHeader title="Members" icon={Users} />
            <ul className="space-y-2">
              {group.members.map((member) => (
                <li key={member} className="flex items-center gap-3 rounded-xl bg-ivory/70 px-3 py-2.5">
                  <Avatar name={member} />
                  <span className="flex min-w-0 flex-1 flex-col gap-x-3 min-[420px]:flex-row min-[420px]:items-center lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
                    <span className="flex min-w-0 flex-1 items-center font-semibold">
                      <span className="truncate">{member}</span>
                      <YouPill member={member} />
                    </span>
                    <span className="shrink-0 text-[0.8rem] text-ink-muted">
                      paid <span className="font-bold text-ink tabular-nums">{formatMoney(paidByMember(member))}</span>
                    </span>
                  </span>
                  {payeeOf(group, member).methods.length > 0 && (
                    <IconButton
                      label={`${member}’s payment details`}
                      icon={Landmark}
                      onClick={() => setPaying({ member })}
                      className="-my-1 -mr-1.5"
                    />
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5 reveal sm:p-6">
            <CardHeader title="Balances" icon={Scale} />
            <ul className="space-y-2">
              {group.members.map((member) => {
                const balance = balances[member] ?? 0;
                const tone = balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'neutral';
                return (
                  <li key={member} className="flex items-center justify-between gap-3 rounded-xl bg-ivory/70 px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="flex items-center font-semibold">
                        <span className="truncate">{member}</span>
                        <YouPill member={member} />
                      </span>
                      <span className="block text-[0.8rem] text-ink-muted">
                        {tone === 'positive' ? 'is owed' : tone === 'negative' ? 'owes' : 'settled up'}
                      </span>
                    </span>
                    {/* Re-keyed on change so the pill pops when a balance moves. */}
                    <Pill key={balance} tone={tone} className="animate-pop">
                      {tone === 'neutral' ? formatMoney(0) : formatSignedMoney(balance)}
                    </Pill>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-5 reveal sm:p-6">
            <CardHeader title="Settle up" icon={HandCoins} />
            {transfers.length > 0 ? (
              <ul className="space-y-2.5">
                {transfers.map((transfer) => (
                  <SettleRow
                    key={`${transfer.from}->${transfer.to}`}
                    group={group}
                    transfer={transfer}
                    isMe={(member) => member === group.myMember}
                    myUserId={user.id}
                    onPay={() => setPaying({ member: transfer.to, transfer })}
                    onSettle={() => setConfirm({ type: 'settle', transfer })}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={CircleCheck} title={expenses.length ? 'All settled up' : 'Nothing to settle'}>
                {expenses.length ? 'Nobody owes anything in this group.' : 'Balances appear once you add expenses.'}
              </EmptyState>
            )}
          </Card>
        </div>

        {settlements.length > 0 && (
          <Card className="mt-6 p-5 reveal sm:p-6">
            <CardHeader title="Settlement history" icon={History} />
            <ul className="divide-y divide-line">
              {settlements.map((settlement) => (
                <li key={settlement.id} className="flex items-center gap-3 py-3 animate-fade-in first:pt-0 last:pb-0">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-positive-soft text-positive">
                    <Check size={16} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-semibold">{settlement.from}</span> paid{' '}
                      <span className="font-semibold">{settlement.to}</span>
                    </p>
                    <p className="text-[0.8rem] text-ink-muted">{formatDate(settlement.settledAt)}</p>
                  </div>
                  <span className="font-bold tabular-nums">{formatMoney(settlement.amount)}</span>
                  <IconButton
                    label={`Undo ${settlement.from}'s payment to ${settlement.to}`}
                    icon={Undo2}
                    onClick={() => setConfirm({ type: 'undo', settlement })}
                  />
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="mt-6 p-5 reveal sm:p-6 lg:mt-8">
          <CardHeader
            title="All expenses"
            icon={Receipt}
            action={
              expenses.length > 0 && (
                <Button variant="secondary" size="sm" icon={Plus} iconMotion="rotate" onClick={() => setEditor({ type: 'addExpense' })}>
                  Add
                </Button>
              )
            }
          />
          {expenses.length > 0 ? (
            <ul className="space-y-2.5">
              {expenses.map((expense) => {
                const Icon = CATEGORY_ICONS[expense.category] ?? Receipt;
                return (
                  <li
                    key={expense.id}
                    className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-3 reveal sm:gap-4 sm:px-4"
                  >
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest text-paper shadow-[inset_0_-3px_0_rgb(0_0_0/0.18)] sm:size-11"
                      title={expense.category}
                    >
                      <Icon size={20} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{expense.title}</p>
                      <p className="mt-0.5 font-bold tabular-nums text-ink sm:hidden">{formatMoney(expense.amount)}</p>
                      <p className="mt-0.5 text-sm text-ink-muted">
                        Paid by {expense.paidBy} · {formatDate(expense.date)}
                        <span className="hidden md:inline">
                          {' '}
                          · {expense.category} · {expense.splitMethod === 'custom' ? 'custom split' : 'split equally'} between{' '}
                          {expense.splitAmong.length}
                        </span>
                      </p>
                    </div>
                    <span className="mr-1 hidden shrink-0 text-lg font-bold tabular-nums text-ink sm:block">
                      {formatMoney(expense.amount)}
                    </span>
                    <div className="-my-1 flex shrink-0 flex-col items-center sm:my-0 sm:flex-row">
                      <IconButton label={`Edit ${expense.title}`} icon={Pencil} onClick={() => setEditor({ type: 'editExpense', expense })} />
                      <IconButton
                        label={`Delete ${expense.title}`}
                        icon={Trash2}
                        tone="danger"
                        onClick={() => setConfirm({ type: 'deleteExpense', expense })}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={Receipt}
              title="No expenses yet"
              action={
                <Button icon={Plus} iconMotion="rotate" onClick={() => setEditor({ type: 'addExpense' })}>
                  Add the first expense
                </Button>
              }
            >
              Record what someone paid and KhataYaarana works out who owes whom.
            </EmptyState>
          )}
        </Card>
      </PageBody>

      {editor?.type === 'addExpense' && <ExpenseFormModal group={group} onClose={() => setEditor(null)} />}
      {editor?.type === 'editExpense' && <ExpenseFormModal group={group} expense={editor.expense} onClose={() => setEditor(null)} />}
      {editor?.type === 'editGroup' && <GroupFormModal group={group} onClose={() => setEditor(null)} onDeleted={onDeleted} />}
      {editor?.type === 'share' && <ShareGroupModal group={group} onClose={() => setEditor(null)} onLeft={onDeleted} />}
      {paying && <PayDetailsModal group={group} member={paying.member} transfer={paying.transfer} onClose={() => setPaying(null)} />}

      {confirm?.type === 'deleteExpense' && (
        <ConfirmDialog
          title="Delete this expense?"
          confirmLabel="Delete expense"
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => deleteExpense(confirm.expense.id))}
        >
          <strong className="text-ink">{confirm.expense.title}</strong> ({formatMoney(confirm.expense.amount)}) will be removed
          and everyone's balances updated. This can't be undone.
        </ConfirmDialog>
      )}
      {confirm?.type === 'settle' && (
        <ConfirmDialog
          tone="primary"
          icon={HandCoins}
          title="Record this payment?"
          confirmLabel="Record payment"
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => recordSettlement(group.id, confirm.transfer))}
        >
          Confirm that <strong className="text-ink">{confirm.transfer.from}</strong> has paid{' '}
          <strong className="text-ink">{confirm.transfer.to}</strong>{' '}
          <strong className="text-positive">{formatMoney(confirm.transfer.amount)}</strong>.
        </ConfirmDialog>
      )}
      {confirm?.type === 'undo' && (
        <ConfirmDialog
          title="Undo this settlement?"
          confirmLabel="Undo settlement"
          icon={Undo2}
          onClose={() => setConfirm(null)}
          onConfirm={() => withErrorToast(() => undoSettlement(confirm.settlement.id))}
        >
          {confirm.settlement.from}'s payment of {formatMoney(confirm.settlement.amount)} to {confirm.settlement.to} will be
          removed and the debt will show as outstanding again.
        </ConfirmDialog>
      )}
    </>
  );
}

/**
 * One suggested payment in "Settle up", with where to send it: the payee's
 * preferred account (tap for all of them), a prompt to add yours if you're the one
 * being paid, or a note that they haven't added any.
 */
function SettleRow({
  group,
  transfer,
  isMe,
  myUserId,
  onPay,
  onSettle,
}: {
  group: Group;
  transfer: Transfer;
  isMe: (member: string) => boolean;
  myUserId: string;
  onPay: () => void;
  onSettle: () => void;
}) {
  const { person, methods } = payeeOf(group, transfer.to);
  const preferred = methods[0];
  const PayIcon = preferred ? paymentIcon(preferred.type) : Landmark;
  const payeeIsMe = person?.userId === myUserId;
  return (
    <li className="rounded-xl border border-brass/35 bg-brass-soft/70 p-3 reveal">
      <div className="flex items-center gap-3 pl-0.5">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
            <span className="font-semibold">{transfer.from}</span>
            {isMe(transfer.from) && <Pill tone="neutral" className="shrink-0">You</Pill>}
            <ArrowRight size={14} className="text-brass-ink" aria-hidden />
            <span className="sr-only">pays</span>
            <span className="font-semibold">{transfer.to}</span>
            {isMe(transfer.to) && <Pill tone="neutral" className="shrink-0">You</Pill>}
          </p>
          <p className="mt-0.5 font-bold tabular-nums text-ink">{formatMoney(transfer.amount)}</p>
        </div>
        <Button size="sm" icon={Check} aria-label={`Settle: ${transfer.from} pays ${transfer.to} ${formatMoney(transfer.amount)}`} onClick={onSettle}>
          Settle
        </Button>
      </div>
      {preferred ? (
        <button
          type="button"
          onClick={onPay}
          aria-label={`How to pay ${transfer.to}: ${preferred.provider}${methods.length > 1 ? ` and ${methods.length - 1} more` : ''}`}
          className="mt-2.5 flex w-full items-center gap-3 rounded-lg border border-brass/30 bg-paper/85 px-3 py-2 text-left transition-colors hover:border-brass hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          <PayIcon size={18} className="shrink-0 text-brass-ink" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.85rem] font-semibold text-ink">{preferred.provider}</span>
            <span className="block truncate text-[0.8rem] text-ink-muted">
              <span className="font-mono">{maskedNumber(preferred.accountNumber)}</span>
              {methods.length > 1 && ` · +${methods.length - 1} more`}
            </span>
          </span>
          <span className="flex shrink-0 items-center text-[0.8rem] font-bold text-brass-ink">
            {/* On the narrowest phones the arrow alone, so the bank and number stay readable. */}
            <span className="max-[379px]:hidden">How to pay</span>
            <ChevronRight size={15} aria-hidden />
          </span>
        </button>
      ) : payeeIsMe ? (
        <a
          href={href({ name: 'profile' })}
          className="mt-2.5 flex items-center gap-2 rounded-lg border border-dashed border-brass/60 bg-paper/60 px-3 py-2 text-[0.85rem] font-semibold text-brass-ink transition-colors hover:border-brass hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          <Plus size={15} className="shrink-0" aria-hidden />
          <span className="min-w-0">Add your bank details so {transfer.from} knows where to pay you</span>
        </a>
      ) : (
        <p className="mt-2 pl-0.5 text-[0.8rem] text-ink-muted">
          {person ? `${transfer.to} hasn’t added payment details yet` : `No payment details: ${transfer.to} isn’t on KhataYaarana`}
        </p>
      )}
    </li>
  );
}
