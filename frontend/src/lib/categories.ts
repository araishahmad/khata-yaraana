import {
  Car,
  Clapperboard,
  House,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  UtensilsCrossed,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from './types';

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  Food: UtensilsCrossed,
  Groceries: ShoppingBasket,
  Housing: House,
  Utilities: Zap,
  Transport: Car,
  Travel: Plane,
  Entertainment: Clapperboard,
  Shopping: ShoppingBag,
  Other: Receipt,
};

// Same keyword rules as the backend's categorizeExpense().
const KEYWORDS: [Category, string[]][] = [
  ['Groceries', ['grocery', 'groceries', 'vegetable', 'fruit', 'milk', 'sabzi']],
  ['Food', ['food', 'dinner', 'lunch', 'breakfast', 'pizza', 'restaurant', 'chai', 'biryani']],
  ['Housing', ['rent', 'hostel', 'apartment']],
  ['Utilities', ['bill', 'electricity', 'gas', 'water', 'internet', 'wifi']],
  ['Transport', ['transport', 'uber', 'careem', 'taxi', 'fuel', 'petrol', 'bus']],
  ['Travel', ['hotel', 'trip', 'flight', 'travel', 'ticket']],
  ['Entertainment', ['movie', 'cinema', 'game', 'concert', 'entertainment']],
  ['Shopping', ['shopping', 'clothes', 'mall']],
];

export function suggestCategory(title: string): Category | null {
  const text = title.toLowerCase();
  return KEYWORDS.find(([, words]) => words.some((word) => text.includes(word)))?.[0] ?? null;
}

// Forest, brass and sage tones; each category keeps its colour on every chart.
export const CATEGORY_COLORS: Record<Category, string> = {
  Food: '#16352f',
  Groceries: '#c3975a',
  Utilities: '#6f9284',
  Housing: '#8c5f2c',
  Transport: '#3d6b5f',
  Travel: '#d6bf96',
  Entertainment: '#a9bdb3',
  Shopping: '#5c4426',
  Other: '#a59d8c',
};
