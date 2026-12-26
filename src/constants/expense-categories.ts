import {
  BedDouble,
  Fuel,
  LucideIconData,
  ShoppingBag,
  Tag,
  Ticket,
  TrainFront,
  Utensils,
} from 'lucide-angular';
import {ExpenseCategory} from '../models/expense';

export interface ExpenseCategoryMeta {
  id: ExpenseCategory;
  label: string;
  shortLabel: string;
  emoji: string;
  icon: LucideIconData;
  badgeClass: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryMeta[] = [
  {
    id: 'food',
    label: 'Food & Drinks',
    shortLabel: 'Food',
    emoji: '🍽️',
    icon: Utensils,
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20',
  },
  {
    id: 'stay',
    label: 'Stay & Hotels',
    shortLabel: 'Stay',
    emoji: '🏨',
    icon: BedDouble,
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
  },
  {
    id: 'travel',
    label: 'Travel & Transit',
    shortLabel: 'Travel',
    emoji: '🚕',
    icon: TrainFront,
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20',
  },
  {
    id: 'fuel',
    label: 'Fuel & Road',
    shortLabel: 'Fuel',
    emoji: '⛽',
    icon: Fuel,
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/20',
  },
  {
    id: 'activities',
    label: 'Activities',
    shortLabel: 'Activities',
    emoji: '🎟️',
    icon: Ticket,
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  },
  {
    id: 'shopping',
    label: 'Shopping',
    shortLabel: 'Shopping',
    emoji: '🛍️',
    icon: ShoppingBag,
    badgeClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/20',
  },
  {
    id: 'other',
    label: 'Other',
    shortLabel: 'Other',
    emoji: '🧾',
    icon: Tag,
    badgeClass: 'bg-base-300/60 text-base-content/70 border-base-300',
  },
];

const CATEGORY_MAP = new Map<ExpenseCategory, ExpenseCategoryMeta>(
  EXPENSE_CATEGORIES.map(c => [c.id, c])
);

const DEFAULT_CATEGORY = CATEGORY_MAP.get('other')!;

export function getCategoryMeta(category?: ExpenseCategory | null): ExpenseCategoryMeta {
  if (!category) return DEFAULT_CATEGORY;
  return CATEGORY_MAP.get(category) ?? DEFAULT_CATEGORY;
}
