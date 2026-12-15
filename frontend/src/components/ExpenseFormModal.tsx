import { useId, useMemo, useState, type FormEvent } from 'react';
import { Check, Equal, SlidersHorizontal } from 'lucide-react';
import { useAppData } from '../lib/store';
import { equalShares, fromCents, toCents } from '../lib/ledger';
import { suggestCategory } from '../lib/categories';
import { cx, firstName, formatMoney, parseMoney, todayISO } from '../lib/format';
import { CATEGORIES, type Category, type Expense, type Group, type SplitMethod } from '../lib/types';
import { Button } from './Button';
import { Modal, useDialogState } from './Dialog';
import { Avatar } from './Display';
import { Field, FormError, MoneyInput, SelectInput, TextInput, errorProps, inputClasses } from './Form';

interface ExpenseFormModalProps {
  group: Group;
  expense?: Expense;
  onClose: () => void;
}

const toShareStrings = (shares: Record<string, number>) =>
  Object.fromEntries(Object.entries(shares).map(([member, value]) => [member, value.toFixed(2)]));

export function ExpenseFormModal({ group, expense, onClose }: ExpenseFormModalProps) {
  const { user, saveExpense } = useAppData();
  // "Paid by" starts on you: your member name in this group, else your first name, else the first member.
  const defaultPayer =
    (group.myMember && group.members.includes(group.myMember) ? group.myMember : null) ??
    (group.members.includes(firstName(user.name)) ? firstName(user.name) : group.members[0]);

  const [title, setTitle] = useState(expense?.title ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? defaultPayer);
  const [category, setCategory] = useState<Category>(expense?.category ?? 'Other');
  const [categoryTouched, setCategoryTouched] = useState(Boolean(expense));
  const [date, setDate] = useState(expense?.date ?? todayISO());
  const [splitMethod, setSplitMethod] = useState<SplitMethod>(expense?.splitMethod ?? 'equal');
  const [selected, setSelected] = useState<string[]>(expense?.splitAmong ?? group.members);
  const [shares, setShares] = useState<Record<string, string>>(() =>
    expense?.customAmounts ? toShareStrings(expense.customAmounts) : {}
  );
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { open, close, onExited } = useDialogState(onClose);

  const formId = useId();
  const ids = { title: useId(), amount: useId(), paidBy: useId(), category: useId(), date: useId(), split: useId() };

  const amountValue = parseMoney(amount);
  // Keep the group's member order so leftover paisa land on the same people as on the server.
  const participants = useMemo(() => group.members.filter((m) => selected.includes(m)), [group.members, selected]);
  const equal = useMemo(() => equalShares(amountValue, participants), [amountValue, participants]);
  const assignedCents = participants.reduce((sum, m) => sum + toCents(parseMoney(shares[m] ?? '')), 0);
  const remainingCents = toCents(amountValue) - assignedCents;

  const errors = {
    title: !title.trim() ? 'Add a short description' : null,
    amount: amountValue <= 0 ? 'Enter an amount greater than zero' : null,
    date: !date ? 'Pick a date' : null,
    split: participants.length === 0 ? 'Choose at least one person to split with' : null,
    custom:
      splitMethod === 'custom' && participants.length > 0 && amountValue > 0 && remainingCents !== 0
        ? remainingCents > 0
          ? `${formatMoney(fromCents(remainingCents))} still needs to be assigned`
          : `Shares are ${formatMoney(fromCents(-remainingCents))} over the total`
        : null,
  };
  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  const chooseSplit = (method: SplitMethod) => {
    if (method === 'custom' && splitMethod === 'equal') setShares(toShareStrings(equal));
    setSplitMethod(method);
  };

  const toggleMember = (member: string) =>
    setSelected((current) => (current.includes(member) ? current.filter((m) => m !== member) : [...current, member]));

  const allSelected = participants.length === group.members.length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      await saveExpense(
        {
          groupId: group.id,
          title: title.trim(),
          amount: amountValue,
          paidBy,
          date,
          category,
          splitAmong: participants,
          splitMethod,
          customAmounts:
            splitMethod === 'custom'
              ? Object.fromEntries(participants.map((m) => [m, parseMoney(shares[m] ?? '')]))
              : null,
        },
        expense?.id
      );
      close();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save the expense');
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      title={expense ? 'Edit expense' : 'Add an expense'}
      description={group.name}
      onRequestClose={busy ? () => {} : close}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            {expense ? 'Save changes' : 'Save expense'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-6">
        <FormError message={formError} />

        <Field label="Description" htmlFor={ids.title} error={shown('title')}>
          <TextInput
            id={ids.title}
            data-autofocus
            value={title}
            maxLength={120}
            placeholder="e.g. Groceries, Electricity bill"
            onChange={(event) => {
              setTitle(event.target.value);
              if (!categoryTouched) setCategory(suggestCategory(event.target.value) ?? 'Other');
            }}
            {...errorProps(ids.title, shown('title'))}
          />
        </Field>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Amount" htmlFor={ids.amount} error={shown('amount')}>
            <MoneyInput
              id={ids.amount}
              value={amount}
              onValueChange={setAmount}
              placeholder="0.00"
              {...errorProps(ids.amount, shown('amount'))}
            />
          </Field>
          <Field label="Date" htmlFor={ids.date} error={shown('date')}>
            <input
              id={ids.date}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={cx(inputClasses, 'cursor-pointer')}
              {...errorProps(ids.date, shown('date'))}
            />
          </Field>
          <Field label="Paid by" htmlFor={ids.paidBy}>
            <SelectInput id={ids.paidBy} value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>
              {group.members.map((member) => (
                <option key={member} value={member}>
                  {member}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Category" htmlFor={ids.category}>
            <SelectInput
              id={ids.category}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value as Category);
                setCategoryTouched(true);
              }}
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">How should it be split?</legend>
          <div className="relative grid grid-cols-2 rounded-xl border border-line bg-ivory p-1 shadow-[inset_0_1px_2px_rgb(22_53_47/0.06)]">
            {/* Sliding indicator behind the active option. */}
            <span
              aria-hidden
              className={cx(
                'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-forest shadow-[0_6px_16px_-8px_rgb(22_53_47/0.7)] transition-transform duration-400',
                splitMethod === 'custom' && 'translate-x-full'
              )}
            />
            {(
              [
                { value: 'equal', label: 'Equally', extra: '', icon: Equal },
                { value: 'custom', label: 'Custom', extra: ' amounts', icon: SlidersHorizontal },
              ] as const
            ).map(({ value, label, extra, icon: Icon }) => {
              const active = splitMethod === value;
              return (
                <label
                  key={value}
                  className={cx(
                    'relative z-10 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors duration-300',
                    'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brass',
                    active ? 'text-paper' : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <input
                    type="radio"
                    name={`${formId}-split`}
                    value={value}
                    checked={active}
                    onChange={() => chooseSplit(value)}
                    className="sr-only"
                  />
                  <Icon size={16} aria-hidden className="shrink-0" />
                  <span className="whitespace-nowrap">
                    {label}
                    {/* "Custom amounts" doesn't fit one line on the narrowest phones. */}
                    {extra && <span className="max-[379px]:hidden">{extra}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset
          aria-describedby={
            shown('split') ? `${ids.split}-error` : splitMethod === 'custom' && participants.length > 0 ? `${ids.split}-summary` : undefined
          }
        >
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <legend className="text-sm font-semibold text-ink">Split between</legend>
            <button
              type="button"
              onClick={() => setSelected(allSelected ? [] : group.members)}
              className="-mx-1 -my-2.5 rounded px-2 py-2.5 text-[0.8rem] font-bold text-brass-ink underline decoration-brass/40 underline-offset-4 transition-colors hover:text-forest hover:decoration-forest"
            >
              {allSelected ? 'Clear all' : 'Select everyone'}
            </button>
          </div>

          <ul className="space-y-2">
            {group.members.map((member) => {
              const checked = selected.includes(member);
              return (
                <li
                  key={member}
                  className={cx(
                    'flex min-h-[3.5rem] items-center gap-3 rounded-xl border pr-3 transition-[background-color,border-color,box-shadow] duration-300',
                    checked
                      ? 'border-forest/50 bg-paper shadow-[0_4px_14px_-8px_rgb(22_53_47/0.35)]'
                      : 'border-line bg-ivory/70 hover:border-forest/30 hover:bg-ivory'
                  )}
                >
                  {/* Everything except the custom-amount field toggles the member. */}
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch py-2.5 pl-3.5">
                    <input type="checkbox" checked={checked} onChange={() => toggleMember(member)} className="peer sr-only" />
                    <span
                      aria-hidden
                      className={cx(
                        'flex size-5 shrink-0 items-center justify-center rounded-md border transition-[background-color,border-color] duration-200',
                        'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass',
                        checked ? 'border-forest bg-forest text-paper' : 'border-line-strong bg-paper'
                      )}
                    >
                      {checked && <Check size={13} strokeWidth={3} className="animate-check" />}
                    </span>
                    <Avatar name={member} size="sm" tone={checked ? 'forest' : 'muted'} className="max-[379px]:hidden" />
                    <span className={cx('truncate font-semibold transition-colors duration-200', checked ? 'text-ink' : 'text-ink-muted')}>
                      {member}
                    </span>
                    {checked && splitMethod === 'equal' && (
                      <span className="ml-auto shrink-0 text-sm font-bold text-ink tabular-nums animate-fade-in">
                        {formatMoney(equal[member] ?? 0)}
                      </span>
                    )}
                    {!checked && <span className="ml-auto shrink-0 text-[0.8rem] font-medium text-ink-muted">Not included</span>}
                  </label>

                  {checked && splitMethod === 'custom' && (
                    <MoneyInput
                      compact
                      aria-label={`${member}'s share`}
                      value={shares[member] ?? ''}
                      onValueChange={(value) => setShares((current) => ({ ...current, [member]: value }))}
                      placeholder="0.00"
                      className="w-28 shrink-0 animate-fade-in sm:w-32"
                    />
                  )}
                </li>
              );
            })}
          </ul>

          {splitMethod === 'custom' && participants.length > 0 && (
            <div
              id={`${ids.split}-summary`}
              aria-live="polite"
              className={cx(
                'mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-4 py-3 text-sm font-semibold tabular-nums transition-colors duration-300 animate-fade-in',
                remainingCents === 0 ? 'bg-positive-soft text-positive' : remainingCents > 0 ? 'bg-brass-soft text-brass-ink' : 'bg-danger-soft text-danger'
              )}
            >
              <span>
                {formatMoney(fromCents(assignedCents))} of {formatMoney(amountValue)} assigned
              </span>
              <span>
                {remainingCents === 0
                  ? 'Balanced'
                  : remainingCents > 0
                    ? `${formatMoney(fromCents(remainingCents))} left`
                    : `${formatMoney(fromCents(-remainingCents))} over`}
              </span>
            </div>
          )}

          {shown('split') && (
            <p id={`${ids.split}-error`} className="mt-2 text-sm text-danger">
              {shown('split')}
            </p>
          )}
        </fieldset>
      </form>
    </Modal>
  );
}
