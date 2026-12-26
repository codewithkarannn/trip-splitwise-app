import {inject, Injectable} from '@angular/core';
import {collection, doc, getDocs, limit, query, writeBatch} from 'firebase/firestore';
import {Firestore} from '@angular/fire/firestore';
import {AppUser} from '../models/app-user';
import {Trip} from '../models/trip';
import {computeSplits} from '../utils/expense-split';
import {ExpenseCategory, SplitType} from '../models/expense';

export const DEMO_DEFAULT_BUDGET = 30000;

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

function buildSampleNotes(tripId: string, me: string, nowIso: string) {
  const [aarav, priya, kabir] = DEMO_MEMBERS.map(m => m.uid);
  return [
    {
      tripId,
      title: 'Villa Check-in & Wi-Fi',
      content: 'Check-in at 2 PM (Anjuna Lane 4). Gate PIN: 4829.\nWi-Fi: GoaVilla_5G / sunset2026',
      pinned: true,
      color: 'info',
      createdBy: aarav,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      tripId,
      title: 'Scooter Return Reminder',
      content: 'Return all 4 scooters near Calangute circle before 6 PM Sunday with full tank.',
      pinned: false,
      color: 'warning',
      createdBy: priya,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      tripId,
      title: 'Must-Try Food Spots',
      content: '• Curlies (Anjuna beach seafood)\n• Thalassa (sunset Greek dinner)\n• Infantaria (bakery breakfast)\n• Gunpowder (Assagao lunch)',
      pinned: false,
      color: 'success',
      createdBy: kabir,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      tripId,
      title: 'Emergency & Local Contacts',
      content: 'Villa Caretaker (Raju): +91 98XXX 11220\nScooter Desk (Vicky): +91 98XXX 33440\nAirport Taxi Union: +91 832-XXX-XXXX',
      pinned: false,
      color: 'default',
      createdBy: me,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function buildSamplePacking(tripId: string, me: string, nowIso: string) {
  const [aarav, priya, kabir] = DEMO_MEMBERS.map(m => m.uid);
  const items = [
    {label: 'Driving licence (scooters)', category: 'documents', packed: true, assignedTo: me, quantity: 1},
    {label: 'Hotel booking PDF & IDs', category: 'documents', packed: true, assignedTo: aarav, quantity: 1},
    {label: 'First aid kit & basic meds', category: 'essentials', packed: false, assignedTo: aarav, quantity: 1},
    {label: 'Beach towels', category: 'essentials', packed: false, assignedTo: null, quantity: 4},
    {label: 'Sunscreen SPF 50+', category: 'toiletries', packed: true, assignedTo: priya, quantity: 2},
    {label: 'Aloe vera gel & lip balm', category: 'toiletries', packed: false, assignedTo: priya, quantity: 1},
    {label: 'Portable speaker & charger', category: 'electronics', packed: true, assignedTo: kabir, quantity: 1},
    {label: 'Waterproof phone pouch', category: 'electronics', packed: false, assignedTo: kabir, quantity: 2},
    {label: 'Swimwear & flip-flops', category: 'clothes', packed: false, assignedTo: me, quantity: 1},
    {label: 'Sunglasses & cap', category: 'other', packed: true, assignedTo: me, quantity: 1},
  ];

  return items.map(item => ({
    tripId,
    ...item,
    createdBy: me,
    createdAt: nowIso,
  }));
}

function buildSampleItinerary(tripId: string, me: string, nowIso: string) {
  const stops = [
    {day: 1, time: '14:00', title: 'Check in at Beachfront Villa', location: 'Anjuna Beach, Goa', notes: 'Collect keys from caretaker Raju', estimatedCost: null},
    {day: 1, time: '17:00', title: 'Anjuna Flea Market Walk', location: 'Anjuna Flea Market, Goa', notes: 'Pick up beachwear & souvenirs', estimatedCost: 800},
    {day: 1, time: '19:30', title: 'Sunset Dinner at Curlies', location: 'Anjuna Beach Shack, Goa', notes: 'Table reserved under Aarav', estimatedCost: 3500},
    {day: 2, time: '10:00', title: 'Parasailing & Water Sports', location: 'Calangute Beach, Goa', notes: 'Carry extra pair of clothes', estimatedCost: 4800},
    {day: 2, time: '16:30', title: 'Chapora Fort Sunset', location: 'Chapora Fort, Goa', notes: 'Dil Chahta Hai fort viewpoint', estimatedCost: 500},
    {day: 2, time: '20:30', title: 'Beachside Karaoke & Drinks', location: 'Baga Beach, Goa', notes: 'Split drinks evenly or by exact share', estimatedCost: 2200},
    {day: 3, time: '09:30', title: 'Panaji Café Breakfast & Coffee', location: 'Fontainhas, Panaji, Goa', notes: 'Good spot for souvenir coffee beans', estimatedCost: 1200},
    {day: 3, time: '12:00', title: 'Villa Checkout & Airport Drop', location: 'Dabolim Airport, Goa', notes: 'Return scooters with full tank first', estimatedCost: 1400},
  ];

  return stops.map(stop => ({
    tripId,
    ...stop,
    createdBy: me,
    createdAt: nowIso,
  }));
}

@Injectable({
  providedIn: 'root',
})
export class DemoTripService {
  private fireStore = inject(Firestore);
  private seedingInFlight = new Set<string>();

  async createDemoTrip(currentUser: AppUser): Promise<string> {
    const tripRef = doc(collection(this.fireStore, 'trips'));
    const expensesRef = collection(this.fireStore, `trips/${tripRef.id}/expenses`);
    const now = new Date();
    const nowIso = now.toISOString();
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
      demoPlannerSeeded: true,
      budget: DEMO_DEFAULT_BUDGET,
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

    const notesRef = collection(this.fireStore, `trips/${tripRef.id}/notes`);
    for (const note of buildSampleNotes(tripRef.id, me, nowIso)) {
      batch.set(doc(notesRef), note);
    }

    const packingRef = collection(this.fireStore, `trips/${tripRef.id}/packingItems`);
    for (const item of buildSamplePacking(tripRef.id, me, nowIso)) {
      batch.set(doc(packingRef), item);
    }

    const itineraryRef = collection(this.fireStore, `trips/${tripRef.id}/itinerary`);
    for (const stop of buildSampleItinerary(tripRef.id, me, nowIso)) {
      batch.set(doc(itineraryRef), stop);
    }

    await batch.commit();
    return tripRef.id;
  }

  /**
   * One-time idempotent backfill for existing demo trips created before the
   * Planner add-ons (Itinerary, Packing Checklist, Group Notes, Budget) existed.
   * Only seeds empty subcollections and marks `demoPlannerSeeded: true` so user
   * deletions are respected permanently.
   */
  async ensureDemoPlannerData(trip: Trip, currentUser: AppUser): Promise<void> {
    if (!trip?.isDemo || !trip.id || trip.demoPlannerSeeded || !currentUser?.uid) return;
    if (this.seedingInFlight.has(trip.id)) return;

    this.seedingInFlight.add(trip.id);
    const tripId = trip.id;
    const nowIso = new Date().toISOString();

    try {
      const notesRef = collection(this.fireStore, `trips/${tripId}/notes`);
      const packingRef = collection(this.fireStore, `trips/${tripId}/packingItems`);
      const itineraryRef = collection(this.fireStore, `trips/${tripId}/itinerary`);

      const [notesSnap, packingSnap, itinerarySnap] = await Promise.all([
        getDocs(query(notesRef, limit(1))),
        getDocs(query(packingRef, limit(1))),
        getDocs(query(itineraryRef, limit(1))),
      ]);

      const batch = writeBatch(this.fireStore);

      if (notesSnap.empty) {
        for (const note of buildSampleNotes(tripId, currentUser.uid, nowIso)) {
          batch.set(doc(notesRef), note);
        }
      }

      if (packingSnap.empty) {
        for (const item of buildSamplePacking(tripId, currentUser.uid, nowIso)) {
          batch.set(doc(packingRef), item);
        }
      }

      if (itinerarySnap.empty) {
        for (const stop of buildSampleItinerary(tripId, currentUser.uid, nowIso)) {
          batch.set(doc(itineraryRef), stop);
        }
      }

      const tripUpdates: Record<string, any> = {demoPlannerSeeded: true};
      if (trip.budget === undefined || trip.budget === null) {
        tripUpdates['budget'] = DEMO_DEFAULT_BUDGET;
      }

      batch.update(doc(this.fireStore, `trips/${tripId}`), tripUpdates);
      await batch.commit();
    } catch (error) {
      console.warn('Could not backfill demo planner data:', error);
    } finally {
      this.seedingInFlight.delete(tripId);
    }
  }
}
