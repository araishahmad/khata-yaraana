import { useId, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { parseInviteInput } from '../lib/invite';
import { Button } from './Button';
import { Modal, useDialogState } from './Dialog';
import { Field, TextInput, errorProps } from './Form';

/** "Join group" from the dashboard: type a code (or paste an invite link). */
export function JoinCodeModal({ onClose, onCode }: { onClose: () => void; onCode: (code: string) => void }) {
  const { open, close, onExited } = useDialogState(onClose);
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const code = parseInviteInput(value);
  const id = useId();
  const formId = useId();
  const error = submitted && !code ? 'Enter the 8-character code, like K7QM-4XRP, or paste the invite link' : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (code) onCode(code);
  };

  return (
    <Modal
      open={open}
      onRequestClose={close}
      onExited={onExited}
      size="md"
      title="Join a group"
      description="Use the invite code or link someone shared with you."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} icon={ArrowRight} iconMotion="nudge">
            Continue
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <Field label="Invite code or link" htmlFor={id} error={error} hint="Codes aren’t case-sensitive, and dashes are optional.">
          <TextInput
            id={id}
            data-autofocus
            value={value}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="K7QM-4XRP"
            className="font-mono tracking-[0.08em]"
            onChange={(event) => setValue(event.target.value)}
            {...errorProps(id, error)}
          />
        </Field>
      </form>
    </Modal>
  );
}
