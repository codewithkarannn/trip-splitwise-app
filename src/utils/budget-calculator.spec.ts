import {calculateBudgetStatus} from './budget-calculator';
import {Expense} from '../models/expense';

describe('budget-calculator utilities', () => {
  const makeExpense = (amount: number): Expense => ({
    tripId: 't1',
    title: 'Expense',
    amount,
    date: new Date('2026-01-10'),
    paidBy: 'u1',
    members: ['u1', 'u2'],
    createdAt: new Date('2026-01-10'),
  });

  it('handles missing or zero budgets cleanly', () => {
    const res = calculateBudgetStatus(null, [makeExpense(2000)], 2);
    expect(res.hasBudget).toBeFalse();
    expect(res.status).toBe('none');
    expect(res.spent).toBe(2000);
    expect(res.perPersonSpent).toBe(1000);
  });

  it('classifies ok, warning, and over-budget states accurately', () => {
    const ok = calculateBudgetStatus(10000, [makeExpense(5000)], 4);
    expect(ok.status).toBe('ok');
    expect(ok.rawPercent).toBe(50);
    expect(ok.remaining).toBe(5000);
    expect(ok.perPersonBudget).toBe(2500);
    expect(ok.perPersonSpent).toBe(1250);

    const warn = calculateBudgetStatus(10000, [makeExpense(8000)], 4);
    expect(warn.status).toBe('warning');
    expect(warn.percent).toBe(80);
    expect(warn.remaining).toBe(2000);

    const over = calculateBudgetStatus(10000, [makeExpense(12500)], 4);
    expect(over.status).toBe('over');
    expect(over.rawPercent).toBe(125);
    expect(over.percent).toBe(100);
    expect(over.remaining).toBe(-2500);
  });
});
