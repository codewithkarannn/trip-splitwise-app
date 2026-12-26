import {inject, Injectable} from '@angular/core';
import {Trip} from '../models/trip';
import {Expense} from '../models/expense';
import {AppUser} from '../models/app-user';
import {ExpenseService} from './expense-service';
import {AuthService} from './auth-service';
import {
  getMemberShare,
  getPositiveParticipants,
  isPersonalExpenseFor,
} from '../utils/expense-split';
import {isMemberPaidInExpense} from '../utils/settlement-calculator';

export interface TripBalanceItem {
  tripId: string;
  tripName: string;
  amount: number;
  direction: 'pay' | 'get';
}

export interface PersonBalance {
  user: AppUser;
  direction: 'pay' | 'get';
  netAmount: number;
  rawToPay: number;
  rawToGet: number;
  tripBreakdowns: TripBalanceItem[];
}

export interface ProfileSummary {
  totalTrips: number;
  tripsCreated: number;
  totalExpensesCount: number;
  totalSpend: number;
  totalToPay: number;
  totalToGet: number;
  netBalance: number;
  toPayPeople: PersonBalance[];
  toGetPeople: PersonBalance[];
}

export function calculateProfileSummary(
  currentUid: string,
  trips: Trip[],
  expensesByTrip: Record<string, Expense[]>,
  usersById: Map<string, AppUser>
): ProfileSummary {
  const realTrips = trips.filter(t => !t.isDemo);
  const totalTrips = realTrips.length;
  const tripsCreated = realTrips.filter(t => t.createdBy === currentUid).length;

  let totalSpend = 0;
  let totalExpensesCount = 0;

  const peerTotals = new Map<string, {rawToPay: number; rawToGet: number}>();
  const peerTrips = new Map<string, Map<string, {tripName: string; rawToPay: number; rawToGet: number}>>();

  const addEntry = (
    peerId: string,
    tripId: string,
    tripName: string,
    kind: 'pay' | 'get',
    amount: number
  ) => {
    if (!peerTotals.has(peerId)) {
      peerTotals.set(peerId, {rawToPay: 0, rawToGet: 0});
    }
    const tot = peerTotals.get(peerId)!;
    if (kind === 'pay') tot.rawToPay += amount;
    else tot.rawToGet += amount;

    if (!peerTrips.has(peerId)) {
      peerTrips.set(peerId, new Map());
    }
    const tripMap = peerTrips.get(peerId)!;
    if (!tripMap.has(tripId)) {
      tripMap.set(tripId, {tripName, rawToPay: 0, rawToGet: 0});
    }
    const entry = tripMap.get(tripId)!;
    if (kind === 'pay') entry.rawToPay += amount;
    else entry.rawToGet += amount;
  };

  for (const trip of realTrips) {
    const tripId = trip.id;
    if (!tripId) continue;

    const expenses = expensesByTrip[tripId] ?? [];
    for (const expense of expenses) {
      const participants = getPositiveParticipants(expense);
      if (!participants.length) continue;

      const isUserInvolved = expense.paidBy === currentUid || participants.includes(currentUid);
      if (!isUserInvolved) continue;

      totalExpensesCount += 1;

      if (isPersonalExpenseFor(expense)) {
        if (expense.paidBy === currentUid) {
          totalSpend += expense.amount;
        }
        continue;
      }

      if (participants.includes(currentUid)) {
        totalSpend += getMemberShare(expense, currentUid);
      }

      if (expense.paidBy !== currentUid) {
        if (participants.includes(currentUid) && !isMemberPaidInExpense(expense, currentUid)) {
          const share = getMemberShare(expense, currentUid);
          if (share > 0.001) {
            addEntry(expense.paidBy, tripId, trip.name, 'pay', share);
          }
        }
      } else {
        for (const memberId of participants) {
          if (memberId === currentUid) continue;
          if (!isMemberPaidInExpense(expense, memberId)) {
            const share = getMemberShare(expense, memberId);
            if (share > 0.001) {
              addEntry(memberId, tripId, trip.name, 'get', share);
            }
          }
        }
      }
    }
  }

  const toPayPeople: PersonBalance[] = [];
  const toGetPeople: PersonBalance[] = [];

  for (const [peerId, totals] of peerTotals.entries()) {
    const net = totals.rawToGet - totals.rawToPay;
    if (Math.abs(net) <= 0.01) continue;

    const user: AppUser = usersById.get(peerId) ?? {
      uid: peerId,
      name: 'Trip Member',
      email: null,
      photoURL: null,
    };

    const tripMap = peerTrips.get(peerId) ?? new Map();
    const tripBreakdowns: TripBalanceItem[] = [];
    for (const [tripId, tEntry] of tripMap.entries()) {
      const tripNet = tEntry.rawToGet - tEntry.rawToPay;
      if (Math.abs(tripNet) <= 0.01) continue;
      tripBreakdowns.push({
        tripId,
        tripName: tEntry.tripName,
        amount: Math.round(Math.abs(tripNet)),
        direction: tripNet > 0 ? 'get' : 'pay',
      });
    }
    tripBreakdowns.sort((a, b) => b.amount - a.amount);

    const record: PersonBalance = {
      user,
      direction: net > 0 ? 'get' : 'pay',
      netAmount: Math.round(Math.abs(net)),
      rawToPay: Math.round(totals.rawToPay),
      rawToGet: Math.round(totals.rawToGet),
      tripBreakdowns,
    };

    if (record.netAmount === 0) continue;

    if (record.direction === 'pay') toPayPeople.push(record);
    else toGetPeople.push(record);
  }

  toPayPeople.sort((a, b) => b.netAmount - a.netAmount);
  toGetPeople.sort((a, b) => b.netAmount - a.netAmount);

  const totalToPay = toPayPeople.reduce((sum, p) => sum + p.netAmount, 0);
  const totalToGet = toGetPeople.reduce((sum, p) => sum + p.netAmount, 0);

  return {
    totalTrips,
    tripsCreated,
    totalExpensesCount,
    totalSpend: Math.round(totalSpend),
    totalToPay,
    totalToGet,
    netBalance: totalToGet - totalToPay,
    toPayPeople,
    toGetPeople,
  };
}

@Injectable({
  providedIn: 'root',
})
export class ProfileSummaryService {
  private expenseService = inject(ExpenseService);
  private authService = inject(AuthService);

  async loadProfileSummary(currentUid: string, trips: Trip[]): Promise<ProfileSummary> {
    const validTrips = trips.filter(t => !!t.id && !t.isDemo);

    const expenseEntries = await Promise.all(
      validTrips.map(async trip => {
        const expenses = await this.expenseService.getExpensesOnce(trip.id!);
        return [trip.id!, expenses] as const;
      })
    );

    const expensesByTrip: Record<string, Expense[]> = {};
    const peerIds = new Set<string>();

    for (const [tripId, expenses] of expenseEntries) {
      expensesByTrip[tripId] = expenses;
      for (const exp of expenses) {
        if (exp.paidBy && exp.paidBy !== currentUid) peerIds.add(exp.paidBy);
        for (const m of exp.members ?? []) {
          if (m && m !== currentUid) peerIds.add(m);
        }
        for (const s of exp.splits ?? []) {
          if (s.userId && s.userId !== currentUid) peerIds.add(s.userId);
        }
      }
    }

    const users = await this.authService.getUsersByIdsOnce(Array.from(peerIds));
    const usersById = new Map<string, AppUser>();
    for (const user of users) {
      usersById.set(user.uid, user);
    }

    return calculateProfileSummary(currentUid, validTrips, expensesByTrip, usersById);
  }
}
