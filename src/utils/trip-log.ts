import {Expense, ExpenseCategory, SplitType} from '../models/expense';
import {getMemberShare, getPositiveParticipants, roundCurrency} from './expense-split';
import {getCategoryMeta} from '../constants/expense-categories';

export type TripLogEntryType = 'expense' | 'settlement';

export interface TripLogParticipantShare {
  userId: string;
  amount: number;
  paid: boolean;
  paidAt?: string;
  markedBy?: string;
  isPayer: boolean;
}

export interface TripLogEntry {
  id: string;
  type: TripLogEntryType;
  timestamp: number;
  date: Date;
  hasExactTimestamp: boolean;
  expenseId?: string;
  expenseTitle: string;
  category?: ExpenseCategory;
  splitType?: SplitType;
  amount: number;
  actorUid: string;          // payer for expense, debtor for settlement
  counterpartyUid?: string;  // creditor for settlement
  markedByUid?: string;      // who recorded the settlement
  participants?: TripLogParticipantShare[];
  paidCount?: number;
  totalParticipants?: number;
  expenseRef: Expense;
}

export interface TripLogFilter {
  type?: 'all' | TripLogEntryType;
  userId?: string;
  search?: string;
}

function parseTimestamp(value: any): {date: Date; exact: boolean} {
  if (!value) return {date: new Date(0), exact: false};
  if (value instanceof Date) return {date: value, exact: true};
  if (typeof value?.toDate === 'function') return {date: value.toDate(), exact: true};
  if (typeof value?.seconds === 'number') return {date: new Date(value.seconds * 1000), exact: true};
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? {date: new Date(0), exact: false} : {date: parsed, exact: true};
}

/**
 * Derives a chronological "Who Paid & What" timeline from trip expenses and
 * their recorded settlements. Legacy paid entries without `paidAt` are kept
 * with `hasExactTimestamp: false` so users still see the payment occurred.
 */
export function buildTripActivityLog(expenses: Expense[]): TripLogEntry[] {
  const entries: TripLogEntry[] = [];

  for (const expense of expenses) {
    const participants = getPositiveParticipants(expense);
    const createdParsed = parseTimestamp(expense.createdAt ?? expense.date);
    const expenseDateParsed = parseTimestamp(expense.date ?? expense.createdAt);
    const settlementMap = new Map(
      (expense.settlements ?? []).map(s => [s.userId, s])
    );

    const participantShares: TripLogParticipantShare[] = participants.map(userId => {
      const s = settlementMap.get(userId);
      const isPayer = userId === expense.paidBy;
      return {
        userId,
        amount: roundCurrency(getMemberShare(expense, userId)),
        paid: isPayer ? true : !!s?.paid,
        paidAt: s?.paidAt,
        markedBy: s?.markedBy,
        isPayer,
      };
    });

    const paidCount = participantShares.filter(p => p.paid).length;

    entries.push({
      id: `exp-${expense.id ?? expense.title}-${createdParsed.date.getTime()}`,
      type: 'expense',
      timestamp: createdParsed.date.getTime() || expenseDateParsed.date.getTime(),
      date: expenseDateParsed.exact ? expenseDateParsed.date : createdParsed.date,
      hasExactTimestamp: createdParsed.exact,
      expenseId: expense.id,
      expenseTitle: expense.title,
      category: expense.category,
      splitType: expense.splitType,
      amount: roundCurrency(expense.amount),
      actorUid: expense.paidBy,
      participants: participantShares,
      paidCount,
      totalParticipants: participantShares.length,
      expenseRef: expense,
    });

    // Emit one settlement entry for every non-payer share marked paid
    for (const share of participantShares) {
      if (share.isPayer || !share.paid || share.amount <= 0.001) continue;

      const paidAtParsed = share.paidAt ? parseTimestamp(share.paidAt) : null;
      const hasExact = !!paidAtParsed?.exact;
      const displayDate = hasExact
        ? paidAtParsed!.date
        : (expenseDateParsed.exact ? expenseDateParsed.date : createdParsed.date);
      const sortTime = hasExact
        ? paidAtParsed!.date.getTime()
        : (createdParsed.date.getTime() + 1);

      entries.push({
        id: `set-${expense.id ?? expense.title}-${share.userId}`,
        type: 'settlement',
        timestamp: sortTime,
        date: displayDate,
        hasExactTimestamp: hasExact,
        expenseId: expense.id,
        expenseTitle: expense.title,
        category: expense.category,
        amount: share.amount,
        actorUid: share.userId,
        counterpartyUid: expense.paidBy,
        markedByUid: share.markedBy,
        expenseRef: expense,
      });
    }
  }

  return entries.sort((a, b) => b.timestamp - a.timestamp);
}

export function filterTripActivityLog(
  entries: TripLogEntry[],
  filter: TripLogFilter
): TripLogEntry[] {
  const type = filter.type ?? 'all';
  const userId = filter.userId?.trim() || '';
  const query = filter.search?.trim().toLowerCase() || '';

  return entries.filter(entry => {
    if (type !== 'all' && entry.type !== type) return false;

    if (userId) {
      const involved =
        entry.actorUid === userId ||
        entry.counterpartyUid === userId ||
        entry.markedByUid === userId ||
        !!entry.participants?.some(p => p.userId === userId);
      if (!involved) return false;
    }

    if (query) {
      const catLabel = getCategoryMeta(entry.category).label.toLowerCase();
      const matchesTitle = entry.expenseTitle?.toLowerCase().includes(query);
      const matchesAmount = entry.amount.toString().includes(query);
      const matchesCat = catLabel.includes(query);
      if (!matchesTitle && !matchesAmount && !matchesCat) return false;
    }

    return true;
  });
}
