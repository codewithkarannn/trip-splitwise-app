import {Expense} from '../models/expense';
import {roundCurrency} from './expense-split';

export type BudgetHealth = 'none' | 'ok' | 'warning' | 'over';

export interface BudgetStatus {
  hasBudget: boolean;
  budget: number;
  spent: number;
  remaining: number;
  rawPercent: number;
  percent: number; // clamped 0..100 for progress bar
  status: BudgetHealth;
  perPersonBudget: number;
  perPersonSpent: number;
}

export function calculateBudgetStatus(
  budget: number | null | undefined,
  expenses: Expense[],
  memberCount: number
): BudgetStatus {
  const spent = roundCurrency(
    expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
  );
  const safeMembers = Math.max(1, memberCount || 1);
  const cleanBudget = budget && budget > 0 ? roundCurrency(budget) : 0;

  if (cleanBudget <= 0) {
    return {
      hasBudget: false,
      budget: 0,
      spent,
      remaining: 0,
      rawPercent: 0,
      percent: 0,
      status: 'none',
      perPersonBudget: 0,
      perPersonSpent: roundCurrency(spent / safeMembers),
    };
  }

  const remaining = roundCurrency(cleanBudget - spent);
  const rawPercent = Math.round((spent / cleanBudget) * 100);
  const percent = Math.min(100, Math.max(0, rawPercent));

  let status: BudgetHealth = 'ok';
  if (spent >= cleanBudget) status = 'over';
  else if (rawPercent >= 75) status = 'warning';

  return {
    hasBudget: true,
    budget: cleanBudget,
    spent,
    remaining,
    rawPercent,
    percent,
    status,
    perPersonBudget: roundCurrency(cleanBudget / safeMembers),
    perPersonSpent: roundCurrency(spent / safeMembers),
  };
}
