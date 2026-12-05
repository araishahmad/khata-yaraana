export const CATEGORIES = [
  'Food',
  'Groceries',
  'Housing',
  'Utilities',
  'Transport',
  'Travel',
  'Entertainment',
  'Shopping',
  'Other',
] as const;

export type Category = (typeof CATEGORIES)[number];
export type SplitMethod = 'equal' | 'custom';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
}

/** Someone with an account who can open the group: its owner or a person who joined. */
export interface Person {
  userId: string;
  name: string;
  /** The member name in this group they are, if known. */
  member: string | null;
  role: 'owner' | 'member';
  joinedAt: string;
}

export interface Group {
  id: string;
  name: string;
  members: string[];
  createdAt: string;
  updatedAt: string;
  /** Your role: owners can edit, delete and reset the invite code. */
  role: 'owner' | 'member';
  inviteCode: string | null;
  owner: { id: string; name: string };
  people: Person[];
  /** The member name that is you in this group, if known. */
  myMember: string | null;
}

export interface InvitePreview {
  code: string;
  groupName: string;
  ownerName: string;
  memberCount: number;
  /** Only when signed in: */
  alreadyJoined?: boolean;
  groupId?: string | null;
  members?: { name: string; available: boolean }[];
}

export type JoinChoice = { member: string } | { newMember: string };

export interface Expense {
  id: string;
  groupId: string;
  title: string;
  amount: number;
  paidBy: string;
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  splitAmong: string[];
  splitMethod: SplitMethod;
  customAmounts: Record<string, number> | null;
  category: Category;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  id: string;
  groupId: string;
  from: string;
  to: string;
  amount: number;
  settledAt: string;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

export type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;

export interface GroupInput {
  name: string;
  members: string[];
}

export interface ProfileInput {
  name: string;
  email: string;
  currentPassword?: string;
  newPassword?: string;
}
