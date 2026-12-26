import {
  buildPairwiseExplanation,
  calculateCategoryTotals,
  calculateMemberBalanceSummaries,
  calculateRawBalancesForUser,
  calculateTripSettlements,
  findCanceledPairs,
} from './settlement-calculator';
import {Expense} from '../models/expense';

describe('settlement-calculator utilities', () => {
  const makeExpense = (
    overrides: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'members'>
  ): Expense => ({
    tripId: 't1',
    title: 'Expense',
    date: new Date('2026-01-10'),
    createdAt: new Date('2026-01-10'),
    ...overrides,
  });

  it('computes minimum-cash-flow settlements with custom exact splits', () => {
    const expenses = [
      // u1 paid 1000: u1 owes 200, u2 owes 500, u3 owes 300
      makeExpense({
        amount: 1000,
        paidBy: 'u1',
        members: ['u1', 'u2', 'u3'],
        splitType: 'exact',
        splits: [
          {userId: 'u1', amount: 200},
          {userId: 'u2', amount: 500},
          {userId: 'u3', amount: 300},
        ],
      }),
      // u2 paid 600 for u1 & u2 (equal: 300 each)
      makeExpense({
        amount: 600,
        paidBy: 'u2',
        members: ['u1', 'u2'],
      }),
    ];

    const settlements = calculateTripSettlements(expenses);
    // Net: u1 = +800 - 300 = +500; u2 = -500 + 300 = -200; u3 = -300
    expect(settlements).toEqual([
      {from: 'u3', to: 'u1', amount: 300},
      {from: 'u2', to: 'u1', amount: 200},
    ]);

    const rawForU1 = calculateRawBalancesForUser(expenses, 'u1');
    expect(rawForU1.owedByMe.get('u2')).toBe(300);
    expect(rawForU1.owedToMe.get('u2')).toBe(500);
    expect(rawForU1.owedToMe.get('u3')).toBe(300);
  });

  it('excludes shares marked paid when excludePaid is true', () => {
    const expenses = [
      makeExpense({
        amount: 1000,
        paidBy: 'u1',
        members: ['u1', 'u2'],
        settlements: [
          {userId: 'u1', paid: true},
          {userId: 'u2', paid: true},
        ],
      }),
    ];

    expect(calculateTripSettlements(expenses, {excludePaid: true})).toEqual([]);
    expect(calculateTripSettlements(expenses, {excludePaid: false})).toEqual([
      {from: 'u2', to: 'u1', amount: 500},
    ]);
  });

  it('calculates sorted category totals with legacy expenses defaulting to other', () => {
    const expenses = [
      makeExpense({amount: 600, paidBy: 'u1', members: ['u1'], category: 'food'}),
      makeExpense({amount: 1000, paidBy: 'u1', members: ['u1'], category: 'stay'}),
      makeExpense({amount: 400, paidBy: 'u1', members: ['u1']}),
    ];

    expect(calculateCategoryTotals(expenses)).toEqual([
      {category: 'stay', total: 1000, count: 1, percent: 50},
      {category: 'food', total: 600, count: 1, percent: 30},
      {category: 'other', total: 400, count: 1, percent: 20},
    ]);
  });

  it('builds exact pairwise mutual deduction breakdown', () => {
    const expenses = [
      makeExpense({id: 'e1', title: 'Villa', amount: 3000, paidBy: 'u2', members: ['u1', 'u2']}), // u1 owes u2 1500
      makeExpense({id: 'e2', title: 'Dinner', amount: 1200, paidBy: 'u1', members: ['u1', 'u2']}), // u2 owes u1 600
    ];

    const exp = buildPairwiseExplanation(expenses, 'u1', 'u2');
    expect(exp.totalIOwe).toBe(1500);
    expect(exp.totalTheyOwe).toBe(600);
    expect(exp.directOffset).toBe(600);
    expect(exp.directNet).toBe(-900);
    expect(exp.iOweItems.map(i => i.title)).toEqual(['Villa']);
    expect(exp.theyOweItems.map(i => i.title)).toEqual(['Dinner']);
  });

  it('finds completely canceled-out mutual pairs', () => {
    const expenses = [
      makeExpense({id: 'e1', title: 'Lunch', amount: 600, paidBy: 'u1', members: ['u1', 'u2']}),
      makeExpense({id: 'e2', title: 'Cab', amount: 600, paidBy: 'u2', members: ['u1', 'u2']}),
    ];

    const canceled = findCanceledPairs(expenses, 'u1');
    expect(canceled.length).toBe(1);
    expect(canceled[0].peerUid).toBe('u2');
    expect(canceled[0].directOffset).toBe(300);
    expect(canceled[0].directNet).toBe(0);
  });

  it('computes zero-sum per-member balance summaries', () => {
    const expenses = [
      makeExpense({
        id: 'e1',
        amount: 900,
        paidBy: 'u1',
        members: ['u1', 'u2', 'u3'],
        settlements: [
          {userId: 'u1', paid: true},
          {userId: 'u2', paid: true},
          {userId: 'u3', paid: false},
        ],
      }),
      makeExpense({
        id: 'e2',
        amount: 400,
        paidBy: 'u2',
        members: ['u1', 'u2'],
      }),
    ];

    const summaries = calculateMemberBalanceSummaries(expenses);
    const byId = new Map(summaries.map(s => [s.userId, s]));

    expect(byId.get('u1')).toEqual(jasmine.objectContaining({
      totalPaid: 900,
      totalShare: 500,
      settledIn: 300,
      pendingToGet: 300,
      pendingToPay: 200,
      netPending: 100,
    }));
    expect(byId.get('u2')).toEqual(jasmine.objectContaining({
      totalPaid: 400,
      totalShare: 500,
      settledOut: 300,
      pendingToGet: 200,
      pendingToPay: 0,
      netPending: 200,
    }));
    expect(byId.get('u3')).toEqual(jasmine.objectContaining({
      totalPaid: 0,
      totalShare: 300,
      pendingToPay: 300,
      netPending: -300,
    }));

    const netSum = summaries.reduce((sum, s) => sum + s.netPending, 0);
    expect(netSum).toBe(0);
  });
});
