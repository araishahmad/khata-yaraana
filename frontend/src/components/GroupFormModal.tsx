import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Lock, Trash2, UserPlus, X } from 'lucide-react';
import { useAppData } from '../lib/store';
import { membersInUse } from '../lib/ledger';
import { firstName, plural } from '../lib/format';
import type { Group } from '../lib/types';
import { Button } from './Button';
import { ConfirmDialog, Modal, useDialogState } from './Dialog';
import { Avatar } from './Display';
import { Field, FormError, TextInput, errorProps } from './Form';

const MAX_MEMBERS = 50;

interface GroupFormModalProps {
  group?: Group;
  onClose: () => void;
  onCreated?: (group: Group) => void;
  onDeleted?: () => void;
}

export function GroupFormModal({ group, onClose, onCreated, onDeleted }: GroupFormModalProps) {
  const { user, expenses, settlements, createGroup, updateGroup, deleteGroup, withErrorToast } = useAppData();
  const isEdit = Boolean(group);
  const [name, setName] = useState(group?.name ?? '');
  const [members, setMembers] = useState<string[]>(() => group?.members ?? [firstName(user.name)].filter(Boolean));
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A newly created group is opened only after the dialog has finished animating out.
  const created = useRef<Group | null>(null);
  const { open, close, onExited } = useDialogState(() => {
    onClose();
    if (created.current) onCreated?.(created.current);
  });
  const formId = useId();
  const nameId = useId();
  const memberId = useId();

  const groupExpenses = useMemo(() => (group ? expenses.filter((e) => e.groupId === group.id) : []), [expenses, group]);
  const locked = useMemo(() => {
    if (!group) return new Set<string>();
    const used = membersInUse(groupExpenses, settlements.filter((s) => s.groupId === group.id));
    // Names someone joined the group as are locked too (same rule as the server).
    for (const person of group.people) if (person.role === 'member' && person.member) used.add(person.member);
    return used;
  }, [group, groupExpenses, settlements]);

  const checkDraft = (value: string, current: string[]) => {
    const candidate = value.trim();
    if (!candidate) return 'Type a name first';
    if (candidate.length > 40) return 'Keep names to 40 characters or fewer';
    if (current.some((m) => m.toLowerCase() === candidate.toLowerCase())) return `${candidate} is already in this group`;
    if (current.length >= MAX_MEMBERS) return `A group can have at most ${MAX_MEMBERS} members`;
    return null;
  };

  const addDraft = () => {
    const error = checkDraft(draft, members);
    setDraftError(error);
    if (error) return;
    setMembers([...members, draft.trim()]);
    setDraft('');
  };

  const nameError = submitted && !name.trim() ? 'Give the group a name' : null;
  const membersError = submitted && members.length === 0 && !draft.trim() ? 'Add at least one member' : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setFormError(null);

    // A name typed but not yet added is almost always meant to be included.
    let finalMembers = members;
    if (draft.trim()) {
      const error = checkDraft(draft, members);
      if (error) {
        setDraftError(error);
        return;
      }
      finalMembers = [...members, draft.trim()];
      setMembers(finalMembers);
      setDraft('');
    }
    if (!name.trim() || finalMembers.length === 0) return;

    setBusy(true);
    try {
      const input = { name: name.trim(), members: finalMembers };
      if (group) {
        await updateGroup(group.id, input);
      } else {
        created.current = await createGroup(input);
      }
      close();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save the group');
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onExited={onExited}
        title={isEdit ? 'Edit group' : 'Create a group'}
        description={isEdit ? undefined : 'Add everyone who shares costs in this group.'}
        onRequestClose={busy ? () => {} : close}
        footer={
          <>
            {isEdit && (
              <Button
                variant="dangerGhost"
                icon={Trash2}
                className="max-sm:order-last max-sm:col-span-full sm:mr-auto"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                Delete group
              </Button>
            )}
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={busy}>
              {isEdit ? 'Save changes' : 'Create group'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} noValidate className="space-y-6">
          <FormError message={formError} />

          <Field label="Group name" htmlFor={nameId} error={nameError}>
            <TextInput
              id={nameId}
              data-autofocus
              value={name}
              maxLength={60}
              placeholder="e.g. Hostel Room 12, Murree Trip"
              onChange={(event) => setName(event.target.value)}
              {...errorProps(nameId, nameError)}
            />
          </Field>

          <Field
            label="Members"
            htmlFor={memberId}
            error={draftError ?? membersError}
            aside={<span className="text-[0.8rem] font-medium text-ink-muted">{plural(members.length, 'member')}</span>}
          >
            <div className="flex gap-2.5">
              <TextInput
                id={memberId}
                value={draft}
                maxLength={40}
                placeholder="Add a member by name"
                autoComplete="off"
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (draftError) setDraftError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addDraft();
                  }
                }}
                {...errorProps(memberId, draftError ?? membersError)}
              />
              <Button variant="secondary" size="lg" icon={UserPlus} onClick={addDraft} className="shrink-0 px-4">
                <span className="hidden sm:inline">Add</span>
                <span className="sr-only sm:hidden">Add member</span>
              </Button>
            </div>
          </Field>

          {members.length > 0 && (
            <div>
              <ul className="flex flex-wrap gap-2" aria-label="Group members">
                {members.map((member) => {
                  const isLocked = locked.has(member);
                  return (
                    <li
                      key={member}
                      className="flex items-center gap-2 rounded-full border border-line bg-paper py-1 pl-1 pr-1 shadow-[0_1px_2px_rgb(22_53_47/0.05)] animate-pop"
                    >
                      <Avatar name={member} size="xs" />
                      <span className="max-w-[12rem] truncate text-sm font-semibold text-ink">{member}</span>
                      {isLocked ? (
                        <span
                          className="flex size-8 items-center justify-center text-ink-faint"
                          title={`${member} is in use (expenses, settlements or a person who joined as them), so they can't be removed`}
                        >
                          <Lock size={14} aria-hidden />
                          <span className="sr-only">(in use, can't be removed)</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove ${member}`}
                          title={`Remove ${member}`}
                          onClick={() => setMembers(members.filter((m) => m !== member))}
                          className="flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-2 focus-visible:outline-brass"
                        >
                          <X size={15} aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {locked.size > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-[0.8rem] leading-snug text-ink-muted [&>svg]:mt-[0.2rem]">
                  <Lock size={12} className="shrink-0" aria-hidden /> Members with expenses or settlements, or someone who joined as them, can't be removed.
                </p>
              )}
            </div>
          )}
        </form>
      </Modal>

      {confirmDelete && group && (
        <ConfirmDialog
          title="Delete this group?"
          confirmLabel="Delete group"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => withErrorToast(() => deleteGroup(group.id, onDeleted))}
        >
          <strong className="text-ink">{group.name}</strong> and its {plural(groupExpenses.length, 'expense')} will be
          permanently removed. This can't be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
