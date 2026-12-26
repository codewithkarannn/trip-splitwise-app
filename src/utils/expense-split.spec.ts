import {
  computeSplits,
  getMemberShare,
  isPersonalExpenseFor,
  validateSplits,
} from './expense-split';
import {Expense} from '../models/expense';

describe('expense-split utilities', () => {
  it('distributes equal splits with deterministic paise remainder', () => {
    const splits = computeSplits(100, 'equal', [
      {userId: 'u1'},
      {userId: 'u2'},
      {userId: 'u3'},
    ]);

    expect(splits.map(s => s.amount)).toEqual([33.33, 33.33, 33.34]);
    const total = splits.reduce((sum, s) => sum + s.amount, 0);
    expect(Math.round(total * 100) / 100).toBe(100);
  });

  it('validates and computes exact splits', () => {
    expect(
      validateSplits(1000, 'exact', [
        {userId: 'u1', value: 400},
        {userId: 'u2', value: 500},
      ]).valid
    ).toBeFalse();

    const ok = validateSplits(1000, 'exact', [
      {userId: 'u1', value: 400},
      {userId: 'u2', value: 600},
    ]);
    expect(ok.valid).toBeTrue();

    const splits = computeSplits(1000, 'exact', [
      {userId: 'u1', value: 400},
      {userId: 'u2', value: 600},
    ]);
    expect(splits.map(s => s.amount)).toEqual([400, 600]);
  });

  it('validates and computes percentage splits with raw values preserved', () => {
    expect(
      validateSplits(2000, 'percentage', [
        {userId: 'u1', value: 50},
        {userId: 'u2', value: 40},
      ]).valid
    ).toBeFalse();

    const ok = validateSplits(2000, 'percentage', [
      {userId: 'u1', value: 40},
      {userId: 'u2', value: 30},
      {userId: 'u3', value: 30},
    ]);
    expect(ok.valid).toBeTrue();

    const splits = computeSplits(2000, 'percentage', [
      {userId: 'u1', value: 40},
      {userId: 'u2', value: 30},
      {userId: 'u3', value: 30},
    ]);
    expect(splits).toEqual([
      {userId: 'u1', amount: 800, value: 40},
      {userId: 'u2', amount: 600, value: 30},
      {userId: 'u3', amount: 600, value: 30},
    ]);
  });

  it('validates and computes weighted shares splits', () => {
    expect(
      validateSplits(2400, 'shares', [
        {userId: 'u1', value: 0},
        {userId: 'u2', value: 0},
      ]).valid
    ).toBeFalse();

    const splits = computeSplits(2400, 'shares', [
      {userId: 'u1', value: 2},
      {userId: 'u2', value: 1},
      {userId: 'u3', value: 1},
    ]);
    expect(splits.map(s => s.amount)).toEqual([1200, 600, 600]);
  });

  it('falls back to equal division for legacy expenses without splits', () => {
    const legacy: Expense = {
      tripId: 't1',
      title: 'Cab',
      amount: 900,
      date: new Date('2026-01-10'),
      paidBy: 'u1',
      members: ['u1', 'u2', 'u3'],
      createdAt: new Date('2026-01-10'),
    };

    expect(getMemberShare(legacy, 'u2')).toBe(300);
    expect(getMemberShare(legacy, 'u99')).toBe(0);
    expect(isPersonalExpenseFor(legacy)).toBeFalse();
  });

  it('handles payer-excluded custom split (payer share = 0)', () => {
    const paidForFriend: Expense = {
      tripId: 't1',
      title: 'Friend Ticket',
      amount: 500,
      date: new Date('2026-01-10'),
      paidBy: 'u1',
      members: ['u2'],
      splitType: 'exact',
      splits: [
        {userId: 'u1', amount: 0},
        {userId: 'u2', amount: 500},
      ],
      createdAt: new Date('2026-01-10'),
    };

    expect(getMemberShare(paidForFriend, 'u1')).toBe(0);
    expect(getMemberShare(paidForFriend, 'u2')).toBe(500);
    expect(isPersonalExpenseFor(paidForFriend)).toBeFalse();
  });
});
