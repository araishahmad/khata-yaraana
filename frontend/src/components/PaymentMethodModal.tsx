import { useId, useState, type FormEvent } from 'react';
import { Check, Landmark, Smartphone, Trash2 } from 'lucide-react';
import { useAppData } from '../lib/store';
import { BANKS, MAX_PAYMENT_METHODS, WALLETS, checkAccountNumber, formatAccountNumber } from '../lib/payment';
import { cx } from '../lib/format';
import type { PaymentMethod, PaymentMethodInput, PaymentType } from '../lib/types';
import { Button } from './Button';
import { ConfirmDialog, Modal, useDialogState } from './Dialog';
import { Field, FormError, SelectInput, TextInput, errorProps } from './Form';

const OTHER_WALLET = '__other__';

/** Add or edit one of your bank accounts or mobile wallets. Saves your whole list. */
export function PaymentMethodModal({
  method,
  initialType = 'bank',
  onClose,
}: {
  method?: PaymentMethod;
  initialType?: PaymentType;
  onClose: () => void;
}) {
  const { user, updatePaymentMethods, withErrorToast } = useAppData();
  const list = user.paymentMethods;
  const isEdit = Boolean(method);
  const position = method ? list.findIndex((m) => m.id === method.id) : -1;
  const knownWallet = method?.type === 'wallet' && (WALLETS as readonly string[]).includes(method.provider);

  const [type, setType] = useState<PaymentType>(method?.type ?? initialType);
  const [bankName, setBankName] = useState(method?.type === 'bank' ? method.provider : '');
  const [wallet, setWallet] = useState<string>(method?.type === 'wallet' ? (knownWallet ? method.provider : OTHER_WALLET) : WALLETS[0]);
  const [otherWallet, setOtherWallet] = useState(method?.type === 'wallet' && !knownWallet ? method.provider : '');
  const [accountTitle, setAccountTitle] = useState(method?.accountTitle ?? user.name);
  // One number per type, so switching between bank and wallet doesn't mix them up.
  const [numbers, setNumbers] = useState<Record<PaymentType, string>>({
    bank: method?.type === 'bank' ? formatAccountNumber(method) : '',
    wallet: method?.type === 'wallet' ? formatAccountNumber(method) : '',
  });
  // Shown only when there is a choice: you have other accounts and this isn't already first.
  const canChoosePreferred = list.length > 0 && position !== 0;
  const [preferred, setPreferred] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { open, close, onExited } = useDialogState(onClose);

  const formId = useId();
  const banksId = useId();
  const ids = { bank: useId(), wallet: useId(), otherWallet: useId(), title: useId(), number: useId(), preferred: useId() };

  const provider = type === 'bank' ? bankName.trim() : wallet === OTHER_WALLET ? otherWallet.trim() : wallet;
  const number = numbers[type];
  const checked = checkAccountNumber(type, number);
  const duplicate =
    checked.value !== null && list.some((m) => m.id !== method?.id && m.type === type && m.accountNumber === checked.value);
  const errors = {
    provider: !provider ? (type === 'bank' ? 'Enter the bank’s name' : 'Enter the wallet’s name') : null,
    title: !accountTitle.trim() ? 'Enter the name the account is registered in' : null,
    number: checked.error ?? (duplicate ? 'That account is already in your list' : null),
  };
  const shown = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  const setNumber = (value: string) => setNumbers((current) => ({ ...current, [type]: value }));
  // Once it is valid, show the number grouped so it's easy to check by eye.
  const tidyNumber = () => {
    if (checked.value) setNumber(formatAccountNumber({ type, accountNumber: checked.value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);
    if (Object.values(errors).some(Boolean) || !checked.value) return;
    if (!isEdit && list.length >= MAX_PAYMENT_METHODS) {
      setFormError(`You can add up to ${MAX_PAYMENT_METHODS} accounts and wallets. Remove one first.`);
      return;
    }

    const entry: PaymentMethodInput = { id: method?.id, type, provider, accountTitle: accountTitle.trim(), accountNumber: checked.value };
    let next: PaymentMethodInput[] = isEdit ? list.map((m) => (m.id === method!.id ? entry : m)) : [...list, entry];
    if (canChoosePreferred && preferred) next = [entry, ...next.filter((m) => m !== entry)];

    setBusy(true);
    try {
      await updatePaymentMethods(next, isEdit ? 'Payment details updated' : type === 'bank' ? 'Bank account added' : 'Wallet added');
      close();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save your payment details');
      setBusy(false);
    }
  };

  const title = isEdit ? 'Edit payment details' : type === 'bank' ? 'Add a bank account' : 'Add a mobile wallet';

  return (
    <>
      <Modal
        open={open}
        onExited={onExited}
        size="md"
        title={title}
        description="People you share a group with will see this."
        onRequestClose={busy ? () => {} : close}
        footer={
          <>
            {isEdit && (
              <Button
                variant="dangerGhost"
                icon={Trash2}
                className="max-sm:order-last max-sm:col-span-full sm:mr-auto"
                onClick={() => setConfirmRemove(true)}
                disabled={busy}
              >
                Remove
              </Button>
            )}
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={busy}>
              {isEdit ? 'Save changes' : 'Add'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} noValidate className="space-y-5">
          <FormError message={formError} />

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-ink">Type</legend>
            <div className="relative grid grid-cols-2 rounded-xl border border-line bg-ivory p-1 shadow-[inset_0_1px_2px_rgb(22_53_47/0.06)]">
              <span
                aria-hidden
                className={cx(
                  'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-forest shadow-[0_6px_16px_-8px_rgb(22_53_47/0.7)] transition-transform duration-400',
                  type === 'wallet' && 'translate-x-full'
                )}
              />
              {(
                [
                  { value: 'bank', label: 'Bank account', icon: Landmark },
                  { value: 'wallet', label: 'Mobile wallet', icon: Smartphone },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={cx(
                    'relative z-10 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold transition-colors duration-300',
                    'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brass',
                    type === value ? 'text-paper' : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <input
                    type="radio"
                    name={`${formId}-type`}
                    value={value}
                    checked={type === value}
                    onChange={() => {
                      setType(value);
                      setSubmitted(false);
                      setFormError(null);
                    }}
                    className="sr-only"
                  />
                  <Icon size={16} aria-hidden className="shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {type === 'bank' ? (
            <Field label="Bank name" htmlFor={ids.bank} error={shown('provider')}>
              <TextInput
                id={ids.bank}
                value={bankName}
                list={banksId}
                maxLength={60}
                autoComplete="off"
                placeholder="e.g. Meezan Bank"
                onChange={(event) => setBankName(event.target.value)}
                {...errorProps(ids.bank, shown('provider'))}
              />
              <datalist id={banksId}>
                {BANKS.map((bank) => (
                  <option key={bank} value={bank} />
                ))}
              </datalist>
            </Field>
          ) : (
            <>
              <Field label="Wallet" htmlFor={ids.wallet}>
                <SelectInput id={ids.wallet} value={wallet} onChange={(event) => setWallet(event.target.value)}>
                  {WALLETS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  <option value={OTHER_WALLET}>Other…</option>
                </SelectInput>
              </Field>
              {wallet === OTHER_WALLET && (
                <Field label="Wallet name" htmlFor={ids.otherWallet} error={shown('provider')}>
                  <TextInput
                    id={ids.otherWallet}
                    value={otherWallet}
                    maxLength={60}
                    autoComplete="off"
                    placeholder="e.g. UPaisa"
                    onChange={(event) => setOtherWallet(event.target.value)}
                    {...errorProps(ids.otherWallet, shown('provider'))}
                  />
                </Field>
              )}
            </>
          )}

          <Field
            label="Account title"
            htmlFor={ids.title}
            error={shown('title')}
            hint={type === 'bank' ? 'The name the bank account is registered in.' : 'The name the wallet is registered in.'}
          >
            <TextInput
              id={ids.title}
              value={accountTitle}
              maxLength={60}
              autoComplete="name"
              onChange={(event) => setAccountTitle(event.target.value)}
              {...errorProps(ids.title, shown('title'))}
            />
          </Field>

          {type === 'bank' ? (
            <Field
              label="Account number or IBAN"
              htmlFor={ids.number}
              error={shown('number')}
              hint="Your IBAN (24 characters, starting with PK) or your account number."
            >
              <TextInput
                id={ids.number}
                value={number}
                maxLength={60}
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="PK36 SCBL 0000 0011 2345 6702"
                className="font-mono tracking-wide"
                onChange={(event) => setNumber(event.target.value)}
                onBlur={tidyNumber}
                {...errorProps(ids.number, shown('number'))}
              />
            </Field>
          ) : (
            <Field label="Mobile number" htmlFor={ids.number} error={shown('number')} hint="The number the wallet is registered to.">
              <TextInput
                id={ids.number}
                type="tel"
                value={number}
                maxLength={20}
                inputMode="tel"
                autoComplete="tel"
                placeholder="0300 1234567"
                className="font-mono tracking-wide"
                onChange={(event) => setNumber(event.target.value)}
                onBlur={tidyNumber}
                {...errorProps(ids.number, shown('number'))}
              />
            </Field>
          )}

          {canChoosePreferred ? (
            <label htmlFor={ids.preferred} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-ivory/60 p-3.5">
              <input
                id={ids.preferred}
                type="checkbox"
                checked={preferred}
                onChange={(event) => setPreferred(event.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={cx(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-200',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass',
                  preferred ? 'border-forest bg-forest text-paper' : 'border-line-strong bg-paper'
                )}
              >
                {preferred && <Check size={13} strokeWidth={3} className="animate-check" />}
              </span>
              <span className="text-sm">
                <span className="font-semibold text-ink">Make this my preferred account</span>
                <span className="block text-ink-muted">It’s shown first when someone needs to pay you.</span>
              </span>
            </label>
          ) : (
            list.length === 0 && <p className="text-[0.85rem] text-ink-muted">This will be your preferred account. You can add more later.</p>
          )}
        </form>
      </Modal>

      {confirmRemove && method && (
        <ConfirmDialog
          title="Remove this account?"
          confirmLabel="Remove"
          icon={Trash2}
          onClose={() => setConfirmRemove(false)}
          onConfirm={() =>
            withErrorToast(async () => {
              await updatePaymentMethods(
                list.filter((m) => m.id !== method.id),
                `${method.provider} removed`
              );
              close();
            })
          }
        >
          <strong className="text-ink">{method.provider}</strong> ({formatAccountNumber(method)}) will no longer be shown to your
          group mates.
        </ConfirmDialog>
      )}
    </>
  );
}
