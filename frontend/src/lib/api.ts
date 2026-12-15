import type { Expense, ExpenseInput, Group, GroupInput, InvitePreview, JoinChoice, PaymentMethodInput, ProfileInput, Settlement, Transfer, User } from './types';

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '/api').replace(/\/$/, '');
const TOKEN_KEY = 'khatayaarana.token';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let unauthorizedHandler: (() => void) | null = null;

/** Called when a signed-in request comes back 401 (expired or revoked session). */
export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = tokenStore.get();
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the KhataYaarana server. Check that the backend is running.", 0);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler?.();
    throw new ApiError(data?.error ?? `Request failed (${response.status})`, response.status);
  }
  return data as T;
}

type AuthResult = { token: string; user: User };

export const api = {
  signup: (input: { name: string; email: string; password: string }) =>
    request<AuthResult>('/auth/signup', 'POST', input),
  login: (input: { email: string; password: string }) => request<AuthResult>('/auth/login', 'POST', input),
  /** Emails a 6-digit reset code. The server answers the same whether or not the email has an account. */
  forgotPassword: (email: string) => request<{ message: string }>('/auth/forgot-password', 'POST', { email }),
  resetPassword: (input: { email: string; otp: string; password: string }) =>
    request<{ message: string }>('/auth/reset-password', 'POST', input),
  me: () => request<{ user: User }>('/auth/me').then((r) => r.user),
  updateProfile: (input: ProfileInput) => request<{ user: User }>('/auth/me', 'PUT', input).then((r) => r.user),
  /** Replaces your payment methods with this list, in this order (the first is preferred). */
  updatePaymentMethods: (paymentMethods: PaymentMethodInput[]) =>
    request<{ user: User }>('/auth/me/payment-methods', 'PUT', { paymentMethods }).then((r) => r.user),

  listGroups: () => request<{ groups: Group[] }>('/groups').then((r) => r.groups),
  createGroup: (input: GroupInput) => request<{ group: Group }>('/groups', 'POST', input).then((r) => r.group),
  updateGroup: (id: string, input: GroupInput) =>
    request<{ group: Group }>(`/groups/${id}`, 'PUT', input).then((r) => r.group),
  deleteGroup: (id: string) => request<unknown>(`/groups/${id}`, 'DELETE'),
  resetInviteCode: (id: string) => request<{ group: Group }>(`/groups/${id}/invite`, 'POST').then((r) => r.group),
  leaveGroup: (id: string) => request<unknown>(`/groups/${id}/leave`, 'POST'),
  removePerson: (id: string, userId: string) =>
    request<{ group: Group }>(`/groups/${id}/people/${userId}`, 'DELETE').then((r) => r.group),

  previewInvite: (code: string) =>
    request<{ invite: InvitePreview }>(`/invites/${encodeURIComponent(code)}`).then((r) => r.invite),
  joinGroup: (code: string, choice: JoinChoice) =>
    request<{ group: Group; alreadyJoined: boolean }>(`/invites/${encodeURIComponent(code)}/join`, 'POST', choice),

  listExpenses: () => request<{ expenses: Expense[] }>('/expenses').then((r) => r.expenses),
  createExpense: (input: ExpenseInput) =>
    request<{ expense: Expense }>('/expenses', 'POST', input).then((r) => r.expense),
  updateExpense: (id: string, input: ExpenseInput) =>
    request<{ expense: Expense }>(`/expenses/${id}`, 'PUT', input).then((r) => r.expense),
  deleteExpense: (id: string) => request<unknown>(`/expenses/${id}`, 'DELETE'),

  listSettlements: () => request<{ settlements: Settlement[] }>('/settlements').then((r) => r.settlements),
  createSettlement: (groupId: string, transfer: Transfer) =>
    request<{ settlement: Settlement }>('/settlements', 'POST', { groupId, ...transfer }).then((r) => r.settlement),
  deleteSettlement: (id: string) => request<unknown>(`/settlements/${id}`, 'DELETE'),
};
