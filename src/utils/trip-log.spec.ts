import {buildTripActivityLog, filterTripActivityLog} from './trip-log';
import {Expense} from '../models/expense';

describe('trip-log utilities', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      tripId: 't1',
      title: 'Beachfront Villa',
      amount: 6000,
      date: new Date('2026-01-10'),
      paidBy: 'u1',
      members: ['u1', 'u2'],
      category: 'stay',
      createdAt: '2026-01-10T10:00:00.000Z',
      settlements: [
        {userId: 'u1', paid: true},
        {userId: 'u2', paid: true, paidAt: '2026-01-12T15:30:00.000Z', markedBy: 'u1'},
      ],
    },
    {
      id: 'e2',
      tripId: 't1',
      title: 'Legacy Dinner',
      amount: 1000,
      date: new Date('2026-01-11'),
      paidBy: 'u2',
      members: ['u2', 'u3'],
      category: 'food',
      createdAt: '2026-01-11T12:00:00.000Z',
      settlements: [
        {userId: 'u2', paid: true},
        {userId: 'u3', paid: true}, // legacy: no paidAt
      ],
    },
  ];

  it('builds reverse-chronological log mixing expenses and settlements', () => {
    const log = buildTripActivityLog(expenses);
    expect(log.length).toBe(4);
    // Most recent is e1 settlement on Jan 12
    expect(log[0].type).toBe('settlement');
    expect(log[0].actorUid).toBe('u2');
    expect(log[0].counterpartyUid).toBe('u1');
    expect(log[0].markedByUid).toBe('u1');
    expect(log[0].hasExactTimestamp).toBeTrue();
    expect(log[0].amount).toBe(3000);

    const legacySettlement = log.find(e => e.type === 'settlement' && e.expenseId === 'e2');
    expect(legacySettlement).toBeTruthy();
    expect(legacySettlement!.hasExactTimestamp).toBeFalse();
  });

  it('filters log by type, person, and search query', () => {
    const log = buildTripActivityLog(expenses);

    expect(filterTripActivityLog(log, {type: 'settlement'}).length).toBe(2);
    expect(filterTripActivityLog(log, {type: 'expense'}).length).toBe(2);
    expect(filterTripActivityLog(log, {userId: 'u3'}).length).toBe(2);
    expect(filterTripActivityLog(log, {search: 'villa'}).length).toBe(2);
    expect(filterTripActivityLog(log, {search: 'food'}).length).toBe(2);
  });
});
