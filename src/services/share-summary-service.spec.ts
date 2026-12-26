import {
  buildTripInviteMessage,
  buildTripJoinUrl,
  buildWhatsAppTripSummary,
  buildWhatsAppUrl,
} from './share-summary-service';
import {Trip} from '../models/trip';
import {AppUser} from '../models/app-user';
import {Expense} from '../models/expense';

describe('share-summary-service', () => {
  const users: AppUser[] = [
    {uid: 'u1', name: 'Karan', email: null, photoURL: null, upiId: 'karan@okaxis'},
    {uid: 'u2', name: 'Priya', email: null, photoURL: null, upiId: 'priya@okicici'},
  ];

  const trip: Trip = {
    id: 't1',
    name: 'Goa Trip',
    createdBy: 'u1',
    shareCode: 'GOA123',
    tripDate: new Date('2026-01-15'),
    members: ['u1', 'u2'],
    createdAt: new Date('2026-01-01'),
  };

  const expenses: Expense[] = [
    {
      tripId: 't1',
      title: 'Hotel',
      amount: 4000,
      date: new Date('2026-01-15'),
      paidBy: 'u1',
      members: ['u1', 'u2'],
      category: 'stay',
      createdAt: new Date('2026-01-15'),
    },
  ];

  it('formats full summary with categories, UPI IDs, and share code', () => {
    const text = buildWhatsAppTripSummary({
      trip,
      expenses,
      users,
      includeCategories: true,
      includeUpiIds: true,
    });

    expect(text).toContain('*Goa Trip*');
    expect(text).toContain('*Category Breakdown*');
    expect(text).toContain('Stay');
    expect(text).toContain('Priya → Karan: ₹2,000 (UPI: karan@okaxis)');
    expect(text).toContain('Join code: GOA123');
  });

  it('respects toggle options and hides share code for demo trips', () => {
    const text = buildWhatsAppTripSummary({
      trip: {...trip, isDemo: true},
      expenses: [],
      users,
      includeCategories: false,
      includeUpiIds: false,
    });

    expect(text).not.toContain('*Category Breakdown*');
    expect(text).not.toContain('UPI:');
    expect(text).not.toContain('Join code:');
    expect(text).toContain('Everyone is all settled!');
  });

  it('encodes WhatsApp wa.me share URLs properly', () => {
    const url = buildWhatsAppUrl('Hello & ₹500');
    expect(url).toBe('https://wa.me/?text=Hello%20%26%20%E2%82%B9500');
  });

  it('includes Who Paid What and mutual offset annotations when enabled', () => {
    const mutualExpenses: Expense[] = [
      ...expenses, // Priya owes Karan 2000 (Hotel 4000)
      {
        tripId: 't1',
        title: 'Dinner',
        amount: 1200,
        date: new Date('2026-01-16'),
        paidBy: 'u2',
        members: ['u1', 'u2'],
        category: 'food',
        createdAt: new Date('2026-01-16'),
      }, // Karan owes Priya 600
    ];

    const withPaid = buildWhatsAppTripSummary({
      trip,
      expenses: mutualExpenses,
      users,
      includePaidSummary: true,
    });
    expect(withPaid).toContain('*Who Paid What*');
    expect(withPaid).toContain('Karan: paid ₹4,000 (share ₹2,600)');
    expect(withPaid).toContain('after ₹600 mutual offset');

    const withoutPaid = buildWhatsAppTripSummary({
      trip,
      expenses: mutualExpenses,
      users,
      includePaidSummary: false,
    });
    expect(withoutPaid).not.toContain('*Who Paid What*');
  });

  it('builds trip join URLs with encoded share codes', () => {
    expect(buildTripJoinUrl('goa 123', 'https://example.com/')).toBe(
      'https://example.com/dashboard?join=GOA%20123'
    );
  });

  it('builds customizable single-trip invite messages', () => {
    const defaultInvite = buildTripInviteMessage({
      trip,
      inviterName: 'Karan',
      includeDate: true,
      includeJoinLink: true,
      joinBaseUrl: 'https://splitwise.karanvishwakarma.in',
    });

    expect(defaultInvite).toContain('Karan invited you to join *Goa Trip*');
    expect(defaultInvite).toContain('Join Code: *GOA123*');
    expect(defaultInvite).toContain('https://splitwise.karanvishwakarma.in/dashboard?join=GOA123');
    expect(defaultInvite).toContain('15 Jan 2026');

    const customInvite = buildTripInviteMessage({
      trip,
      customMessage: 'Pack your bags! 🏖️',
      includeDate: false,
      includeJoinLink: false,
    });

    expect(customInvite).toBe('Pack your bags! 🏖️\n\n🔑 Join Code: *GOA123*');
  });

  it('includes trip budget line when budget is configured', () => {
    const text = buildWhatsAppTripSummary({
      trip: {...trip, budget: 10000},
      expenses,
      users,
    });
    expect(text).toContain('🎯 Budget: ₹4,000 / ₹10,000 (40% used)');
  });
});
