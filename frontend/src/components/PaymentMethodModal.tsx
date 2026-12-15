import { useId, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAppData } from '../lib/store';
import { formatAccountNumber } from '../lib/payment';
import type { PaymentMethod, PaymentType } from '../lib/types';
import { Button } from './Button';
import { ConfirmDialog, Modal, useDialogState } from './Dialog';
import { PaymentMethodForm } from './PaymentMethodForm';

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
  // Everyone keeps at least one, so friends always know where to pay them.
  const [isOnly] = useState(isEdit && list.length === 1);
  const [type, setType] = useState<PaymentType>(method?.type ?? initialType);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { open, close, onExited } = useDialogState(onClose);
  const formId = useId();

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
            {isEdit && !isOnly && (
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
        <PaymentMethodForm
          formId={formId}
          method={method}
          type={type}
          onTypeChange={setType}
          busy={busy}
          onBusyChange={setBusy}
          onSaved={close}
        />
        {isOnly && (
          <p className="mt-5 text-[0.85rem] text-ink-muted">
            This is your only account, so it can’t be removed. Add another one first if you want to replace it.
          </p>
        )}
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
