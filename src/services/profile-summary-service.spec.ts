import {calculateProfileSummary} from './profile-summary-service';
import {Trip} from '../models/trip';
import {Expense} from '../models/expense';
import {AppUser} from '../models/app-user';

describe('calculateProfileSummary', () => {
  const me = 'u1';
  const alice: AppUser = { uid: 'u2', name: 'Alice', email: 'alice@example.com', photoURL: null };
  const bob: AppUser = { uid: 'u3', name: 'Bob', email: null, photoURL: null, isGuest: true };
  const usersById = new Map<string, AppUser>([
    ['u2', alice],
    ['u3', bob],
  ]);

  const makeTrip = (id: string, name: string, createdBy = me): Trip => ({
    id,
    name,
    createdBy,
    shareCode: 'ABC123',
    tripDate: new Date('2026-01-10'),
    members: ['u1', 'u2', 'u3'],
    createdAt: new Date('2026-01-01'),
  });

  const makeExpense = (overrides: Partial<Expense> & Pick<Expense, 'tripId' | 'amount' | 'paidBy' | 'members'>): Expense => ({
    title: 'Expense',
    date: new Date('2026-01-10'),
    createdAt: new Date('2026-01-10'),
    ...overrides,
  });

  it('should count personal expenses in totalSpend with zero debt', () => {
    const trips = [makeTrip('t1', 'Goa')];
    const expenses = {
      t1: [makeExpense({ tripId: 't1', amount: 500, paidBy: me, members: [me] })],
    };

    const result = calculateProfileSummary(me, trips, expenses, usersById);

    expect(result.totalTrips).toBe(1);
    expect(result.tripsCreated).toBe(1);
    expect(result.totalExpensesCount).toBe(1);
    expect(result.totalSpend).toBe(500);
    expect(result.totalToPay).toBe(0);
    expect(result.totalToGet).toBe(0);
    expect(result.netBalance).toBe(0);
    expect(result.toPayPeople).toEqual([]);
    expect(result.toGetPeople).toEqual([]);
  });

  it('should compute unpaid split balances and exclude paid settlements', () => {
    const trips = [makeTrip('t1', 'Goa')];
    const expenses = {
      t1: [
        // I paid 900 split 3 ways (300 each): Alice paid, Bob unpaid
        makeExpense({
          tripId: 't1',
          amount: 900,
          paidBy: me,
          members: [me, 'u2', 'u3'],
          settlements: [
            { userId: me, paid: true },
            { userId: 'u2', paid: true },
            { userId: 'u3', paid: false },
          ],
        }),
        // Alice paid 400 split 2 ways (200 each): I am unpaid
        makeExpense({
          tripId: 't1',
          amount: 400,
          paidBy: 'u2',
          members: [me, 'u2'],
          settlements: [
            { userId: 'u2', paid: true },
            { userId: me, paid: false },
          ],
        }),
      ],
    };

    const result = calculateProfileSummary(me, trips, expenses, usersById);

    expect(result.totalSpend).toBe(500); // 300 + 200
    expect(result.totalToGet).toBe(300); // from Bob
    expect(result.totalToPay).toBe(200); // to Alice
    expect(result.netBalance).toBe(100);
    expect(result.toGetPeople.map(p => [p.user.uid, p.netAmount])).toEqual([['u3', 300]]);
    expect(result.toPayPeople.map(p => [p.user.uid, p.netAmount])).toEqual([['u2', 200]]);
  });

  it('should treat legacy expenses without settlements as unpaid', () => {
    const trips = [makeTrip('t1', 'Manali', 'u2')];
    const expenses = {
      t1: [makeExpense({ tripId: 't1', amount: 600, paidBy: 'u2', members: [me, 'u2'] })],
    };

    const result = calculateProfileSummary(me, trips, expenses, usersById);

    expect(result.tripsCreated).toBe(0);
    expect(result.totalToPay).toBe(300);
    expect(result.toPayPeople[0].user.uid).toBe('u2');
  });

  it('should net mutual debts across multiple trips and preserve trip breakdowns', () => {
    const trips = [makeTrip('t1', 'Goa'), makeTrip('t2', 'Coorg')];
    const expenses = {
      t1: [makeExpense({ tripId: 't1', amount: 1000, paidBy: me, members: [me, 'u2'] })], // Alice owes me 500
      t2: [makeExpense({ tripId: 't2', amount: 400, paidBy: 'u2', members: [me, 'u2'] })], // I owe Alice 200
    };

    const result = calculateProfileSummary(me, trips, expenses, usersById);

    expect(result.totalToGet).toBe(300);
    expect(result.totalToPay).toBe(0);
    expect(result.toGetPeople.length).toBe(1);
    expect(result.toGetPeople[0].rawToGet).toBe(500);
    expect(result.toGetPeople[0].rawToPay).toBe(200);
    expect(result.toGetPeople[0].tripBreakdowns).toEqual([
      { tripId: 't1', tripName: 'Goa', amount: 500, direction: 'get' },
      { tripId: 't2', tripName: 'Coorg', amount: 200, direction: 'pay' },
    ]);
  });

  it('should omit peers whose net balance settles to zero', () => {
    const trips = [makeTrip('t1', 'Goa'), makeTrip('t2', 'Coorg')];
    const expenses = {
      t1: [makeExpense({ tripId: 't1', amount: 400, paidBy: me, members: [me, 'u2'] })],
      t2: [makeExpense({ tripId: 't2', amount: 400, paidBy: 'u2', members: [me, 'u2'] })],
    };

    const result = calculateProfileSummary(me, trips, expenses, usersById);

    expect(result.toPayPeople).toEqual([]);
    expect(result.toGetPeople).toEqual([]);
    expect(result.netBalance).toBe(0);
  });

  it('should respect custom splits and exclude demo trips from profile summary', () => {
    const realTrip = makeTrip('t1', 'Goa');
    const demoTrip: Trip = {...makeTrip('t-demo', 'Goa Demo', 'u2'), isDemo: true};
    const expenses = {
      t1: [
        makeExpense({
          tripId: 't1',
          amount: 1000,
          paidBy: me,
          members: [me, 'u2'],
          splitType: 'exact',
          splits: [
            {userId: me, amount: 250},
            {userId: 'u2', amount: 750},
          ],
        }),
      ],
      't-demo': [
        makeExpense({tripId: 't-demo', amount: 5000, paidBy: 'u2', members: [me, 'u2']}),
      ],
    };

    const result = calculateProfileSummary(me, [realTrip, demoTrip], expenses, usersById);

    expect(result.totalTrips).toBe(1);
    expect(result.totalSpend).toBe(250);
    expect(result.totalToGet).toBe(750);
    expect(result.totalToPay).toBe(0);
  });
});
