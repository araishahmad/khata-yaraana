import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { api, ApiError } from './api';
import { formatMoney } from './format';
import { useToast } from '../components/Toast';
import type { Expense, ExpenseInput, Group, GroupInput, JoinChoice, PaymentMethodInput, ProfileInput, Settlement, Transfer, User } from './types';

export interface LoadedData {
  user: User;
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
}

export async function loadAll(): Promise<LoadedData> {
  const [user, groups, expenses, settlements] = await Promise.all([
    api.me(),
    api.listGroups(),
    api.listExpenses(),
    api.listSettlements(),
  ]);
  return { user, groups, expenses, settlements };
}

interface AppData extends LoadedData {
  createGroup: (input: GroupInput) => Promise<Group>;
  updateGroup: (id: string, input: GroupInput) => Promise<Group>;
  deleteGroup: (id: string, beforeRemove?: () => void) => Promise<void>;
  saveExpense: (input: ExpenseInput, id?: string) => Promise<Expense>;
  deleteExpense: (id: string) => Promise<void>;
  recordSettlement: (groupId: string, transfer: Transfer) => Promise<void>;
  undoSettlement: (id: string) => Promise<void>;
  updateProfile: (input: ProfileInput) => Promise<User>;
  /** Saves your full list of bank accounts and wallets, in order (the first is preferred). */
  updatePaymentMethods: (methods: PaymentMethodInput[], message?: string) => Promise<User>;
  resetInviteCode: (groupId: string) => Promise<Group>;
  leaveGroup: (groupId: string, beforeRemove?: () => void) => Promise<void>;
  removePerson: (groupId: string, userId: string) => Promise<Group>;
  /** Joins through an invite code, then reloads so the group's expenses come along. */
  joinGroup: (code: string, choice: JoinChoice) => Promise<Group>;
  /** Fetches everything again (shared groups change while you're away). */
  reload: () => Promise<void>;
  logout: () => void;
  /** Runs an action and shows its error as a toast (re-throwing so dialogs stay open). */
  withErrorToast: <T>(action: () => Promise<T>) => Promise<T>;
}

const AppDataContext = createContext<AppData | null>(null);

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData must be used inside AppDataProvider');
  return context;
}

const nowISO = () => new Date().toISOString();

/** Puts an item first, replacing any copy already in the list (a background refresh may have fetched it). */
const withFirst = <T extends { id: string }>(item: T, list: T[]) => [item, ...list.filter((x) => x.id !== item.id)];

export function AppDataProvider({ initial, onLogout, children }: { initial: LoadedData; onLogout: () => void; children: ReactNode }) {
  const [data, setRawData] = useState(initial);
  // Counts changes made by actions, so a background refresh that was already
  // in flight can't overwrite them with its older snapshot.
  const changes = useRef(0);
  const setData = useCallback((update: SetStateAction<LoadedData>) => {
    changes.current += 1;
    setRawData(update);
  }, []);
  const dataRef = useRef(data);
  dataRef.current = data;
  const notify = useToast();

  // Keeps the dashboard's "most recently active first" order right without a refetch.
  const touchGroup = (groups: Group[], groupId: string) =>
    groups.map((group) => (group.id === groupId ? { ...group, updatedAt: nowISO() } : group));

  const withErrorToast = useCallback(
    async <T,>(action: () => Promise<T>) => {
      try {
        return await action();
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) {
          notify(error instanceof Error ? error.message : 'Something went wrong', 'error');
        }
        throw error;
      }
    },
    [notify]
  );

  const reload = useCallback(async () => {
    const before = changes.current;
    const fresh = await loadAll();
    // You changed something while this was loading: what's on screen is newer, keep it.
    if (changes.current === before) setRawData(fresh);
  }, []);

  // Shared groups change while you're away: refresh quietly when you come back
  // to the app (at most every 20 seconds). Failures are ignored; the next
  // action will surface any real problem.
  useEffect(() => {
    let last = Date.now();
    const onReturn = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 20_000) return;
      last = Date.now();
      reload().catch(() => {});
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, [reload]);

  const actions = useMemo(
    () => ({
      async createGroup(input: GroupInput) {
        const group = await api.createGroup(input);
        setData((d) => ({ ...d, groups: withFirst(group, d.groups) }));
        notify(`Created “${group.name}”`);
        return group;
      },
      async updateGroup(id: string, input: GroupInput) {
        const group = await api.updateGroup(id, input);
        setData((d) => ({ ...d, groups: d.groups.map((g) => (g.id === id ? group : g)) }));
        notify('Group updated');
        return group;
      },
      async deleteGroup(id: string, beforeRemove?: () => void) {
        const name = dataRef.current.groups.find((g) => g.id === id)?.name ?? 'Group';
        await api.deleteGroup(id);
        // Runs in the same tick as the state update, so callers can navigate away
        // without the deleted group's page flashing a "not found" state.
        beforeRemove?.();
        setData((d) => ({
          ...d,
          groups: d.groups.filter((g) => g.id !== id),
          expenses: d.expenses.filter((e) => e.groupId !== id),
          settlements: d.settlements.filter((s) => s.groupId !== id),
        }));
        notify(`Deleted “${name}”`, 'info');
      },
      async saveExpense(input: ExpenseInput, id?: string) {
        const expense = id ? await api.updateExpense(id, input) : await api.createExpense(input);
        setData((d) => ({
          ...d,
          groups: touchGroup(d.groups, expense.groupId),
          expenses: id ? d.expenses.map((e) => (e.id === id ? expense : e)) : withFirst(expense, d.expenses),
        }));
        notify(id ? `Updated “${expense.title}”` : `Added “${expense.title}”`);
        return expense;
      },
      async deleteExpense(id: string) {
        await api.deleteExpense(id);
        setData((d) => {
          const expense = d.expenses.find((e) => e.id === id);
          return {
            ...d,
            groups: expense ? touchGroup(d.groups, expense.groupId) : d.groups,
            expenses: d.expenses.filter((e) => e.id !== id),
          };
        });
        notify('Expense deleted', 'info');
      },
      async recordSettlement(groupId: string, transfer: Transfer) {
        const settlement = await api.createSettlement(groupId, transfer);
        setData((d) => ({ ...d, groups: touchGroup(d.groups, groupId), settlements: withFirst(settlement, d.settlements) }));
        notify(`${transfer.from} paid ${transfer.to} ${formatMoney(transfer.amount)}`);
      },
      async undoSettlement(id: string) {
        await api.deleteSettlement(id);
        setData((d) => ({ ...d, settlements: d.settlements.filter((s) => s.id !== id) }));
        notify('Settlement undone', 'info');
      },
      async resetInviteCode(groupId: string) {
        const group = await api.resetInviteCode(groupId);
        setData((d) => ({ ...d, groups: d.groups.map((g) => (g.id === groupId ? group : g)) }));
        notify('New invite link ready. The old one no longer works.', 'info');
        return group;
      },
      async leaveGroup(groupId: string, beforeRemove?: () => void) {
        const name = dataRef.current.groups.find((g) => g.id === groupId)?.name ?? 'the group';
        await api.leaveGroup(groupId);
        beforeRemove?.();
        setData((d) => ({
          ...d,
          groups: d.groups.filter((g) => g.id !== groupId),
          expenses: d.expenses.filter((e) => e.groupId !== groupId),
          settlements: d.settlements.filter((s) => s.groupId !== groupId),
        }));
        notify(`You left “${name}”`, 'info');
      },
      async removePerson(groupId: string, userId: string) {
        const person = dataRef.current.groups.find((g) => g.id === groupId)?.people.find((p) => p.userId === userId);
        const group = await api.removePerson(groupId, userId);
        setData((d) => ({ ...d, groups: d.groups.map((g) => (g.id === groupId ? group : g)) }));
        notify(`${person?.name ?? 'They'} can no longer open this group`, 'info');
        return group;
      },
      async joinGroup(code: string, choice: JoinChoice) {
        const { group, alreadyJoined } = await api.joinGroup(code, choice);
        setData(await loadAll());
        if (!alreadyJoined) notify(`You joined “${group.name}”`);
        return group;
      },
      async updateProfile(input: ProfileInput) {
        const user = await api.updateProfile(input);
        setData((d) => ({ ...d, user }));
        notify('Profile saved');
        return user;
      },
      async updatePaymentMethods(methods: PaymentMethodInput[], message = 'Payment details saved') {
        const user = await api.updatePaymentMethods(methods);
        setData((d) => ({
          ...d,
          user,
          // Your own entry in every group shows the new details straight away.
          groups: d.groups.map((group) => ({
            ...group,
            people: group.people.map((person) => (person.userId === user.id ? { ...person, paymentMethods: user.paymentMethods } : person)),
          })),
        }));
        notify(message);
        return user;
      },
    }),
    [notify]
  );

  const value = useMemo<AppData>(
    () => ({ ...data, ...actions, reload, logout: onLogout, withErrorToast }),
    [data, actions, reload, onLogout, withErrorToast]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}
