import {inject, Injectable} from '@angular/core';
import {collection, doc, writeBatch} from 'firebase/firestore';
import {Firestore} from '@angular/fire/firestore';
import {AppUser} from '../models/app-user';
import {Trip} from '../models/trip';
import {computeSplits} from '../utils/expense-split';
import {ExpenseCategory, SplitType} from '../models/expense';

export const DEMO_MEMBERS: AppUser[] = [
  {
    uid: 'demo-aarav',
    name: 'Aarav Sharma',
    email: null,
    photoURL: '/avatars/explorer.svg',
    avatarType: 'preset',
    upiId: 'aarav.demo@okaxis',
    isGuest: true,
  },
  {
    uid: 'demo-priya',
    name: 'Priya Nair',
    email: null,
    photoURL: '/avatars/palm.svg',
    avatarType: 'preset',
    upiId: 'priya.demo@okicici',
    isGuest: true,
  },
  {
    uid: 'demo-kabir',
    name: 'Kabir Mehta',
    email: null,
    photoURL: '/avatars/camera.svg',
    avatarType: 'preset',
    upiId: 'kabir.demo@oksbi',
    isGuest: true,
  },
];

@Injectable({
  providedIn: 'root',
})
export class DemoTripService {
  private fireStore = inject(Firestore);

  async createDemoTrip(currentUser: AppUser): Promise<string> {
    const tripRef = doc(collection(this.fireStore, 'trips'));
    const expensesRef = collection(this.fireStore, `trips/${tripRef.id}/expenses`);
    const now = new Date();
    const daysAgo = (days: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() - days);
      return d.toISOString().split('T')[0];
    };

    const me = currentUser.uid;
    const [aarav, priya, kabir] = DEMO_MEMBERS.map(m => m.uid);
    const allIds = [me, aarav, priya, kabir];

    const tripData: Omit<Trip, 'id'> = {
      name: 'Goa Weekend (Demo)',
      createdBy: me,
      shareCode: 'DEMO',
      tripDate: now,
      members: [me],
      isDemo: true,
      demoMembers: DEMO_MEMBERS,
      budget: 30000,
      createdAt: now,
    };

    const makeExpense = (spec: {
      title: string;
      amount: number;
      daysAgo: number;
      paidBy: string;
      category: ExpenseCategory;
      splitType: SplitType;
      entries: {userId: string; value?: number}[];
      notes?: string;
      paidUserIds?: string[];
      createdOffsetMs: number;
    }) => {
      const splits = computeSplits(spec.amount, spec.splitType, spec.entries);
      const members = Array.from(new Set(splits.filter(s => s.amount > 0).map(s => s.userId)));
      const paidSet = new Set([spec.paidBy, ...(spec.paidUserIds ?? [])]);
      const settlements = members.map((userId, idx) => {
        const paid = paidSet.has(userId);
        if (!paid) return {userId, paid: false};
        if (userId === spec.paidBy) return {userId, paid: true};
        return {
          userId,
          paid: true,
          paidAt: new Date(now.getTime() - Math.max(30000, spec.createdOffsetMs - (idx + 1) * 45000)).toISOString(),
          markedBy: userId,
        };
      });

      return {
        tripId: tripRef.id,
        title: spec.title,
        amount: spec.amount,
        date: daysAgo(spec.daysAgo),
        paidBy: spec.paidBy,
        members,
        category: spec.category,
        splitType: spec.splitType,
        splits,
        settlements,
        notes: spec.notes ?? '',
        createdAt: new Date(now.getTime() - spec.createdOffsetMs).toISOString(),
      };
    };

    const sampleExpenses = [
      // Unpaid expense owed by current user so desktop UPI QR code works immediately
      makeExpense({
        title: 'Beachfront Villa (2 nights)',
        amount: 12000,
        daysAgo: 3,
        paidBy: aarav,
        category: 'stay',
        splitType: 'equal',
        entries: allIds.map(userId => ({userId})),
        notes: 'Anjuna villa booking including breakfast. Try clicking Pay now to preview the UPI QR code!',
        paidUserIds: [kabir],
        createdOffsetMs: 600000,
      }),
      // Exact custom split paid by current user
      makeExpense({
        title: 'Seafood Dinner at Curlies',
        amount: 3400,
        daysAgo: 2,
        paidBy: me,
        category: 'food',
        splitType: 'exact',
        entries: [
          {userId: me, value: 900},
          {userId: aarav, value: 1100},
          {userId: priya, value: 700},
          {userId: kabir, value: 700},
        ],
        notes: 'Exact split based on dishes and drinks ordered.',
        createdOffsetMs: 500000,
      }),
      // Shares split paid by Priya
      makeExpense({
        title: 'Scooter Rentals',
        amount: 2400,
        daysAgo: 2,
        paidBy: priya,
        category: 'travel',
        splitType: 'shares',
        entries: [
          {userId: me, value: 2},
          {userId: priya, value: 1},
          {userId: aarav, value: 1},
        ],
        notes: 'You took 2 scooters for extra day; Priya and Aarav took 1 each.',
        createdOffsetMs: 400000,
      }),
      // Percentage split paid by current user
      makeExpense({
        title: 'Road Trip Fuel',
        amount: 2000,
        daysAgo: 2,
        paidBy: me,
        category: 'fuel',
        splitType: 'percentage',
        entries: [
          {userId: me, value: 40},
          {userId: aarav, value: 30},
          {userId: kabir, value: 30},
        ],
        notes: 'Split 40% / 30% / 30% by distance driven.',
        paidUserIds: [aarav],
        createdOffsetMs: 300000,
      }),
      // Already settled equal split paid by Kabir
      makeExpense({
        title: 'Parasailing & Water Sports',
        amount: 4800,
        daysAgo: 1,
        paidBy: kabir,
        category: 'activities',
        splitType: 'equal',
        entries: allIds.map(userId => ({userId})),
        notes: 'Calangute beach combo package — already settled.',
        paidUserIds: allIds,
        createdOffsetMs: 200000,
      }),
      // Personal expense
      makeExpense({
        title: 'Souvenirs & Coffee Beans',
        amount: 850,
        daysAgo: 1,
        paidBy: me,
        category: 'shopping',
        splitType: 'equal',
        entries: [{userId: me}],
        notes: 'Personal purchase from Panaji market.',
        createdOffsetMs: 100000,
      }),
    ];

    const batch = writeBatch(this.fireStore);
    batch.set(tripRef, tripData);
    for (const exp of sampleExpenses) {
      batch.set(doc(expensesRef), exp);
    }

    // Seed sample Group Notes
    const notesRef = collection(this.fireStore, `trips/${tripRef.id}/notes`);
    const sampleNotes = [
      {
        tripId: tripRef.id,
        title: 'Villa Check-in & Wi-Fi',
        content: 'Check-in at 2 PM (Anjuna Lane 4). Gate PIN: 4829.\nWi-Fi: GoaVilla_5G / sunset2026',
        pinned: true,
        color: 'info',
        createdBy: aarav,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        tripId: tripRef.id,
        title: 'Scooter Return Reminder',
        content: 'Return all 4 scooters near Calangute circle before 6 PM Sunday with full tank.',
        pinned: false,
        color: 'warning',
        createdBy: priya,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ];
    for (const note of sampleNotes) {
      batch.set(doc(notesRef), note);
    }

    // Seed sample Packing Checklist
    const packingRef = collection(this.fireStore, `trips/${tripRef.id}/packingItems`);
    const samplePacking = [
      {label: 'Sunscreen SPF 50+', category: 'toiletries', packed: true, assignedTo: priya, quantity: 2},
      {label: 'Driving licence (scooters)', category: 'documents', packed: true, assignedTo: me, quantity: 1},
      {label: 'First aid kit & basic meds', category: 'essentials', packed: false, assignedTo: aarav, quantity: 1},
      {label: 'Portable speaker & charger', category: 'electronics', packed: true, assignedTo: kabir, quantity: 1},
      {label: 'Beach towels', category: 'essentials', packed: false, assignedTo: null, quantity: 4},
      {label: 'Swimwear & flip-flops', category: 'clothes', packed: false, assignedTo: me, quantity: 1},
    ];
    for (const item of samplePacking) {
      batch.set(doc(packingRef), {
        tripId: tripRef.id,
        ...item,
        createdBy: me,
        createdAt: now.toISOString(),
      });
    }

    // Seed sample Itinerary
    const itineraryRef = collection(this.fireStore, `trips/${tripRef.id}/itinerary`);
    const sampleItinerary = [
      {day: 1, time: '14:00', title: 'Check in at Beachfront Villa', location: 'Anjuna Beach, Goa', notes: 'Collect keys from caretaker', estimatedCost: null},
      {day: 1, time: '19:30', title: 'Sunset Dinner at Curlies', location: 'Anjuna Beach Shack, Goa', notes: 'Table reserved under Aarav', estimatedCost: 3500},
      {day: 2, time: '10:00', title: 'Parasailing & Water Sports', location: 'Calangute Beach, Goa', notes: 'Carry extra pair of clothes', estimatedCost: 4800},
      {day: 2, time: '16:30', title: 'Chapora Fort Sunset', location: 'Chapora Fort, Goa', notes: 'Great view before heading back', estimatedCost: 500},
    ];
    for (const stop of sampleItinerary) {
      batch.set(doc(itineraryRef), {
        tripId: tripRef.id,
        ...stop,
        createdBy: me,
        createdAt: now.toISOString(),
      });
    }

    await batch.commit();
    return tripRef.id;
  }
}
