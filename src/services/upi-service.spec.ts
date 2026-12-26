import {TestBed} from '@angular/core/testing';
import {Firestore} from '@angular/fire/firestore';
import {UpiService} from './upi-service';
import {Expense} from '../models/expense';
import {AppUser} from '../models/app-user';

describe('UpiService', () => {
  let service: UpiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UpiService,
        {provide: Firestore, useValue: {}},
      ],
    });
    service = TestBed.inject(UpiService);
  });

  it('builds payment details using custom split share for debtorUid', () => {
    const expense: Expense = {
      tripId: 't1',
      title: 'Seafood Dinner',
      amount: 2000,
      date: new Date('2026-01-10'),
      paidBy: 'u1',
      members: ['u1', 'u2'],
      splitType: 'exact',
      splits: [
        {userId: 'u1', amount: 1250},
        {userId: 'u2', amount: 750},
      ],
      createdAt: new Date('2026-01-10'),
    };
    const payer: AppUser = {
      uid: 'u1',
      name: 'Aarav Sharma',
      email: null,
      photoURL: null,
      upiId: 'aarav@okaxis',
    };

    const details = service.buildPaymentDetails(expense, payer, 'u2');
    expect(details.amount).toBe('750.00');
    expect(details.upiId).toBe('aarav@okaxis');
    expect(details.note).toBe('Seafood Dinner - Trip share');
  });

  it('builds UPI URI preserving raw @ in pa and encoding pn/tn', () => {
    const uri = service.buildUpiUri({
      payerName: 'Aarav Sharma',
      upiId: 'aarav@okaxis',
      amount: '750.00',
      note: 'Dinner & Drinks',
    });

    expect(uri).toBe(
      'upi://pay?pa=aarav@okaxis&pn=Aarav%20Sharma&am=750.00&cu=INR&tn=Dinner%20%26%20Drinks'
    );
  });

  it('generates a local PNG QR code data URL', async () => {
    const dataUrl = await service.generateQrDataUrl(
      'upi://pay?pa=aarav@okaxis&pn=Aarav&am=100.00&cu=INR&tn=Test'
    );
    expect(dataUrl.startsWith('data:image/png;base64,')).toBeTrue();
  });
});
