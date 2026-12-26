import {Expense, ExpenseSplit, SplitType} from '../models/expense';

export interface SplitEntryInput {
  userId: string;
  value?: number;
}

export interface SplitValidationResult {
  valid: boolean;
  error?: string;
  remaining?: number;
  sum?: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Distributes `total` proportionally according to `weights` with deterministic
 * paise remainder adjustment on the last positive-weight entry so the sum of
 * resolved amounts equals `roundCurrency(total)` strictly.
 */
export function distributeAmount(
  total: number,
  weights: { userId: string; weight: number; rawValue?: number }[]
): ExpenseSplit[] {
  const cleanTotal = roundCurrency(Math.max(0, total));
  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0, w.weight), 0);

  if (!weights.length || totalWeight <= 0 || cleanTotal === 0) {
    return weights.map(w => ({
      userId: w.userId,
      amount: 0,
      ...(w.rawValue !== undefined ? {value: w.rawValue} : {}),
    }));
  }

  let runningSum = 0;
  let lastPositiveIdx = -1;

  const result: ExpenseSplit[] = weights.map((w, idx) => {
    const safeWeight = Math.max(0, w.weight);
    if (safeWeight > 0) lastPositiveIdx = idx;

    const amount = safeWeight > 0
      ? roundCurrency((cleanTotal * safeWeight) / totalWeight)
      : 0;
    runningSum = roundCurrency(runningSum + amount);

    return {
      userId: w.userId,
      amount,
      ...(w.rawValue !== undefined ? {value: roundCurrency(w.rawValue)} : {}),
    };
  });

  if (lastPositiveIdx >= 0) {
    const diff = roundCurrency(cleanTotal - runningSum);
    if (Math.abs(diff) > 0) {
      result[lastPositiveIdx].amount = roundCurrency(
        Math.max(0, result[lastPositiveIdx].amount + diff)
      );
    }
  }

  return result;
}

export function computeSplits(
  total: number,
  splitType: SplitType,
  entries: SplitEntryInput[]
): ExpenseSplit[] {
  const cleanTotal = roundCurrency(Math.max(0, total));
  if (!entries.length) return [];

  switch (splitType) {
    case 'equal':
      return distributeAmount(
        cleanTotal,
        entries.map(e => ({userId: e.userId, weight: 1}))
      );

    case 'exact':
      return entries.map(e => ({
        userId: e.userId,
        amount: roundCurrency(Math.max(0, Number(e.value) || 0)),
      }));

    case 'percentage':
      return distributeAmount(
        cleanTotal,
        entries.map(e => {
          const pct = Math.max(0, Number(e.value) || 0);
          return {userId: e.userId, weight: pct, rawValue: pct};
        })
      );

    case 'shares':
      return distributeAmount(
        cleanTotal,
        entries.map(e => {
          const share = Math.max(0, Number(e.value) || 0);
          return {userId: e.userId, weight: share, rawValue: share};
        })
      );
  }
}

export function validateSplits(
  total: number,
  splitType: SplitType,
  entries: SplitEntryInput[]
): SplitValidationResult {
  const cleanTotal = roundCurrency(Math.max(0, total));

  if (!entries.length) {
    return {valid: false, error: 'Select at least one person to split with.'};
  }

  if (cleanTotal <= 0) {
    return {valid: false, error: 'Amount must be greater than 0.'};
  }

  switch (splitType) {
    case 'equal':
      return {valid: true, sum: cleanTotal, remaining: 0};

    case 'exact': {
      const hasNegative = entries.some(e => (Number(e.value) || 0) < 0);
      if (hasNegative) {
        return {valid: false, error: 'Split amounts cannot be negative.'};
      }
      const sum = roundCurrency(entries.reduce((s, e) => s + (Number(e.value) || 0), 0));
      const remaining = roundCurrency(cleanTotal - sum);
      if (sum <= 0) {
        return {valid: false, error: 'Enter exact amounts for at least one person.', sum, remaining};
      }
      if (Math.abs(remaining) > 0.01) {
        return {
          valid: false,
          error: remaining > 0
            ? `₹${remaining.toFixed(2)} left to assign.`
            : `₹${Math.abs(remaining).toFixed(2)} over the total amount.`,
          sum,
          remaining,
        };
      }
      return {valid: true, sum, remaining: 0};
    }

    case 'percentage': {
      const hasNegative = entries.some(e => (Number(e.value) || 0) < 0);
      if (hasNegative) {
        return {valid: false, error: 'Percentages cannot be negative.'};
      }
      const sum = roundCurrency(entries.reduce((s, e) => s + (Number(e.value) || 0), 0));
      const remaining = roundCurrency(100 - sum);
      if (Math.abs(remaining) > 0.01) {
        return {
          valid: false,
          error: remaining > 0
            ? `${remaining.toFixed(2)}% left to assign.`
            : `${Math.abs(remaining).toFixed(2)}% over 100%.`,
          sum,
          remaining,
        };
      }
      return {valid: true, sum, remaining: 0};
    }

    case 'shares': {
      const hasNegative = entries.some(e => (Number(e.value) || 0) < 0);
      if (hasNegative) {
        return {valid: false, error: 'Shares cannot be negative.'};
      }
      const sum = roundCurrency(entries.reduce((s, e) => s + (Number(e.value) || 0), 0));
      if (sum <= 0) {
        return {valid: false, error: 'Total shares must be greater than 0.', sum: 0};
      }
      return {valid: true, sum, remaining: 0};
    }
  }
}

/**
 * Single source of truth for any member's resolved INR share on an expense.
 * Falls back cleanly to equal division for legacy expenses without `splits`.
 */
export function getMemberShare(expense: Expense, userId: string): number {
  if (expense.splits?.length) {
    const entry = expense.splits.find(s => s.userId === userId);
    return entry ? entry.amount : 0;
  }

  const members = expense.members ?? [];
  if (!members.length || !members.includes(userId)) {
    return 0;
  }

  return expense.amount / members.length;
}

/**
 * Returns unique participant UIDs with a positive share on the expense
 * (or legacy `expense.members` when `splits` is absent).
 */
export function getPositiveParticipants(expense: Expense): string[] {
  if (expense.splits?.length) {
    return Array.from(
      new Set(expense.splits.filter(s => s.amount > 0.001).map(s => s.userId))
    );
  }
  return Array.from(new Set(expense.members ?? []));
}

/**
 * True when the only person owing/sharing the expense is the payer (and matches
 * `uid` when provided).
 */
export function isPersonalExpenseFor(expense: Expense, uid?: string): boolean {
  const participants = getPositiveParticipants(expense);
  if (participants.length !== 1) return false;
  if (participants[0] !== expense.paidBy) return false;
  return uid ? expense.paidBy === uid : true;
}

export function getSplitTypeLabel(splitType?: SplitType): string {
  switch (splitType) {
    case 'exact':
      return 'Exact ₹';
    case 'percentage':
      return 'Percent %';
    case 'shares':
      return 'Shares';
    default:
      return 'Equal';
  }
}
