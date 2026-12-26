import {Expense, ExpenseCategory} from '../models/expense';
import {getMemberShare, getPositiveParticipants, isPersonalExpenseFor, roundCurrency} from './expense-split';

export interface SimplifiedSettlement {
  from: string;
  to: string;
  amount: number;
}

export interface CategoryTotal {
  category: ExpenseCategory;
  total: number;
  count: number;
  percent: number;
}

export interface PairwiseExpenseItem {
  expenseId?: string;
  title: string;
  date: Date;
  category?: ExpenseCategory;
  totalAmount: number;
  shareAmount: number;
}

export interface PairwiseExplanation {
  peerUid: string;
  iOweItems: PairwiseExpenseItem[];
  theyOweItems: PairwiseExpenseItem[];
  totalIOwe: number;
  totalTheyOwe: number;
  directOffset: number; // min(totalIOwe, totalTheyOwe) — TRUE direct mutual deduction
  directNet: number;    // totalTheyOwe - totalIOwe (+ = they owe me, - = I owe them)
}

export interface MemberBalanceSummary {
  userId: string;
  totalPaid: number;
  totalShare: number;
  settledOut: number;
  settledIn: number;
  pendingToPay: number;
  pendingToGet: number;
  netPending: number;
  expenseCount: number;
}

export function isMemberPaidInExpense(expense: Expense, uid: string): boolean {
  if (expense.paidBy === uid) return true;
  if (expense.settlements?.length) {
    const entry = expense.settlements.find(s => s.userId === uid);
    return entry ? entry.paid : false;
  }
  return false;
}

function toSafeDate(date: any): Date {
  if (date instanceof Date) return date;
  if (typeof date?.toDate === 'function') return date.toDate();
  if (typeof date?.seconds === 'number') return new Date(date.seconds * 1000);
  const parsed = new Date(date);
  return isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

/**
 * Computes minimum-cash-flow settlements across a list of expenses.
 * Supports custom splits (`exact`, `percentage`, `shares`) and legacy equal splits.
 * When `excludePaid` is true (default), shares already marked paid in `expense.settlements`
 * are excluded from balances so totals match ProfileSummaryService.
 */
export function calculateTripSettlements(
  expenses: Expense[],
  options: {excludePaid?: boolean} = {excludePaid: true}
): SimplifiedSettlement[] {
  const excludePaid = options.excludePaid ?? true;
  const balance = new Map<string, number>();

  for (const expense of expenses) {
    const participants = getPositiveParticipants(expense);
    if (!participants.length) continue;
    if (isPersonalExpenseFor(expense)) continue;

    for (const memberId of participants) {
      if (memberId === expense.paidBy) continue;
      if (excludePaid && isMemberPaidInExpense(expense, memberId)) continue;

      const share = getMemberShare(expense, memberId);
      if (share <= 0.001) continue;

      balance.set(expense.paidBy, (balance.get(expense.paidBy) ?? 0) + share);
      balance.set(memberId, (balance.get(memberId) ?? 0) - share);
    }
  }

  const creditors: {id: string; amount: number}[] = [];
  const debtors: {id: string; amount: number}[] = [];

  for (const [uid, net] of balance.entries()) {
    if (net > 0.01) creditors.push({id: uid, amount: net});
    if (net < -0.01) debtors.push({id: uid, amount: -net});
  }

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const result: SimplifiedSettlement[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settled = Math.min(debtor.amount, creditor.amount);
    const rounded = Math.round(settled);

    if (rounded > 0) {
      result.push({
        from: debtor.id,
        to: creditor.id,
        amount: rounded,
      });
    }

    debtor.amount -= settled;
    creditor.amount -= settled;

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return result;
}

/**
 * Returns raw unpaid (or all, when `excludePaid: false`) pairwise amounts owed
 * by `currentUid` to each payer and owed to `currentUid` by each debtor.
 */
export function calculateRawBalancesForUser(
  expenses: Expense[],
  currentUid: string,
  options: {excludePaid?: boolean} = {excludePaid: true}
): {owedByMe: Map<string, number>; owedToMe: Map<string, number>} {
  const excludePaid = options.excludePaid ?? true;
  const owedByMe = new Map<string, number>();
  const owedToMe = new Map<string, number>();

  if (!currentUid) return {owedByMe, owedToMe};

  for (const expense of expenses) {
    const participants = getPositiveParticipants(expense);
    if (!participants.length || isPersonalExpenseFor(expense)) continue;

    if (expense.paidBy !== currentUid) {
      if (!participants.includes(currentUid)) continue;
      if (excludePaid && isMemberPaidInExpense(expense, currentUid)) continue;
      const share = getMemberShare(expense, currentUid);
      if (share <= 0.001) continue;
      owedByMe.set(expense.paidBy, (owedByMe.get(expense.paidBy) ?? 0) + share);
    } else {
      for (const memberId of participants) {
        if (memberId === currentUid) continue;
        if (excludePaid && isMemberPaidInExpense(expense, memberId)) continue;
        const share = getMemberShare(expense, memberId);
        if (share <= 0.001) continue;
        owedToMe.set(memberId, (owedToMe.get(memberId) ?? 0) + share);
      }
    }
  }

  return {owedByMe, owedToMe};
}

/**
 * Builds an exact expense-by-expense direct balance breakdown between
 * `currentUid` and `peerUid`, separating true mutual offset from any
 * multi-person simplified settlement rerouting.
 */
export function buildPairwiseExplanation(
  expenses: Expense[],
  currentUid: string,
  peerUid: string,
  options: {excludePaid?: boolean} = {excludePaid: true}
): PairwiseExplanation {
  const excludePaid = options.excludePaid ?? true;
  const iOweItems: PairwiseExpenseItem[] = [];
  const theyOweItems: PairwiseExpenseItem[] = [];

  if (!currentUid || !peerUid || currentUid === peerUid) {
    return {
      peerUid,
      iOweItems,
      theyOweItems,
      totalIOwe: 0,
      totalTheyOwe: 0,
      directOffset: 0,
      directNet: 0,
    };
  }

  for (const expense of expenses) {
    const participants = getPositiveParticipants(expense);
    if (!participants.length || isPersonalExpenseFor(expense)) continue;

    if (expense.paidBy === peerUid && participants.includes(currentUid)) {
      if (excludePaid && isMemberPaidInExpense(expense, currentUid)) continue;
      const shareAmount = roundCurrency(getMemberShare(expense, currentUid));
      if (shareAmount <= 0.001) continue;
      iOweItems.push({
        expenseId: expense.id,
        title: expense.title,
        date: toSafeDate(expense.date),
        category: expense.category,
        totalAmount: expense.amount,
        shareAmount,
      });
    } else if (expense.paidBy === currentUid && participants.includes(peerUid)) {
      if (excludePaid && isMemberPaidInExpense(expense, peerUid)) continue;
      const shareAmount = roundCurrency(getMemberShare(expense, peerUid));
      if (shareAmount <= 0.001) continue;
      theyOweItems.push({
        expenseId: expense.id,
        title: expense.title,
        date: toSafeDate(expense.date),
        category: expense.category,
        totalAmount: expense.amount,
        shareAmount,
      });
    }
  }

  iOweItems.sort((a, b) => b.date.getTime() - a.date.getTime());
  theyOweItems.sort((a, b) => b.date.getTime() - a.date.getTime());

  const totalIOwe = roundCurrency(iOweItems.reduce((sum, item) => sum + item.shareAmount, 0));
  const totalTheyOwe = roundCurrency(theyOweItems.reduce((sum, item) => sum + item.shareAmount, 0));
  const directOffset = roundCurrency(Math.min(totalIOwe, totalTheyOwe));
  const directNet = roundCurrency(totalTheyOwe - totalIOwe);

  return {
    peerUid,
    iOweItems,
    theyOweItems,
    totalIOwe,
    totalTheyOwe,
    directOffset,
    directNet,
  };
}

/**
 * Finds peers whose direct mutual expenses with `currentUid` cancel out to zero.
 */
export function findCanceledPairs(
  expenses: Expense[],
  currentUid: string,
  options: {excludePaid?: boolean} = {excludePaid: true}
): PairwiseExplanation[] {
  if (!currentUid) return [];

  const peerIds = new Set<string>();
  for (const expense of expenses) {
    if (expense.paidBy && expense.paidBy !== currentUid) peerIds.add(expense.paidBy);
    for (const uid of getPositiveParticipants(expense)) {
      if (uid && uid !== currentUid) peerIds.add(uid);
    }
  }

  const canceled: PairwiseExplanation[] = [];
  for (const peerUid of peerIds) {
    const exp = buildPairwiseExplanation(expenses, currentUid, peerUid, options);
    if (exp.directOffset > 0.01 && Math.abs(exp.directNet) <= 0.01) {
      canceled.push(exp);
    }
  }

  return canceled.sort((a, b) => b.directOffset - a.directOffset);
}

/**
 * Computes a full per-member ledger across all trip expenses ("Who Paid What").
 */
export function calculateMemberBalanceSummaries(
  expenses: Expense[],
  seedMemberIds: string[] = []
): MemberBalanceSummary[] {
  const map = new Map<string, MemberBalanceSummary>();

  const ensure = (userId: string): MemberBalanceSummary => {
    let entry = map.get(userId);
    if (!entry) {
      entry = {
        userId,
        totalPaid: 0,
        totalShare: 0,
        settledOut: 0,
        settledIn: 0,
        pendingToPay: 0,
        pendingToGet: 0,
        netPending: 0,
        expenseCount: 0,
      };
      map.set(userId, entry);
    }
    return entry;
  };

  for (const uid of seedMemberIds) {
    if (uid) ensure(uid);
  }

  for (const expense of expenses) {
    const amount = Number(expense.amount) || 0;
    if (amount <= 0) continue;

    if (expense.paidBy) {
      const payer = ensure(expense.paidBy);
      payer.totalPaid = roundCurrency(payer.totalPaid + amount);
      payer.expenseCount += 1;
    }

    const participants = getPositiveParticipants(expense);
    for (const memberId of participants) {
      const share = roundCurrency(getMemberShare(expense, memberId));
      if (share <= 0.001) continue;

      const member = ensure(memberId);
      member.totalShare = roundCurrency(member.totalShare + share);

      if (memberId === expense.paidBy) continue;

      const payer = ensure(expense.paidBy);
      if (isMemberPaidInExpense(expense, memberId)) {
        member.settledOut = roundCurrency(member.settledOut + share);
        payer.settledIn = roundCurrency(payer.settledIn + share);
      } else {
        member.pendingToPay = roundCurrency(member.pendingToPay + share);
        payer.pendingToGet = roundCurrency(payer.pendingToGet + share);
      }
    }
  }

  const summaries = Array.from(map.values()).map(s => ({
    ...s,
    totalPaid: Math.round(s.totalPaid),
    totalShare: Math.round(s.totalShare),
    settledOut: Math.round(s.settledOut),
    settledIn: Math.round(s.settledIn),
    pendingToPay: Math.round(s.pendingToPay),
    pendingToGet: Math.round(s.pendingToGet),
    netPending: Math.round(s.pendingToGet - s.pendingToPay),
  }));

  return summaries.sort((a, b) => b.totalPaid - a.totalPaid || b.totalShare - a.totalShare);
}

export function calculateCategoryTotals(expenses: Expense[]): CategoryTotal[] {
  const totals = new Map<ExpenseCategory, {total: number; count: number}>();
  let grandTotal = 0;

  for (const expense of expenses) {
    const category: ExpenseCategory = expense.category ?? 'other';
    const amount = Number(expense.amount) || 0;
    if (amount <= 0) continue;

    const current = totals.get(category) ?? {total: 0, count: 0};
    current.total = roundCurrency(current.total + amount);
    current.count += 1;
    totals.set(category, current);
    grandTotal = roundCurrency(grandTotal + amount);
  }

  if (grandTotal <= 0) return [];

  return Array.from(totals.entries())
    .map(([category, data]) => ({
      category,
      total: Math.round(data.total),
      count: data.count,
      percent: Math.round((data.total / grandTotal) * 100),
    }))
    .sort((a, b) => b.total - a.total);
}
