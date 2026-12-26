import {Injectable} from '@angular/core';
import {Trip} from '../models/trip';
import {Expense} from '../models/expense';
import {AppUser} from '../models/app-user';
import {getCategoryMeta} from '../constants/expense-categories';
import {
  buildPairwiseExplanation,
  calculateCategoryTotals,
  calculateMemberBalanceSummaries,
  calculateTripSettlements,
} from '../utils/settlement-calculator';

export interface WhatsAppSummaryInput {
  trip: Trip;
  expenses: Expense[];
  users: AppUser[];
  currentUserUid?: string;
  includeCategories?: boolean;
  includeUpiIds?: boolean;
  includePaidSummary?: boolean;
}

export interface TripInviteInput {
  trip: Trip;
  inviterName?: string | null;
  customMessage?: string;
  includeDate?: boolean;
  includeJoinLink?: boolean;
  joinBaseUrl?: string;
}

export function buildTripJoinUrl(shareCode: string, baseUrl?: string): string {
  const origin = (baseUrl ?? (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '');
  const code = encodeURIComponent(shareCode.trim().toUpperCase());
  return `${origin}/dashboard?join=${code}`;
}

export function buildDefaultInviteMessage(tripName: string, inviterName?: string | null): string {
  const name = tripName || 'our trip';
  const host = inviterName?.trim();
  return host
    ? `Hey! ${host} invited you to join *${name}* on Trip Splitwise to track and split expenses easily.`
    : `Hey! Join *${name}* on Trip Splitwise so we can track and split expenses easily.`;
}

export function buildTripInviteMessage(input: TripInviteInput): string {
  const {
    trip,
    inviterName,
    customMessage,
    includeDate = true,
    includeJoinLink = true,
    joinBaseUrl,
  } = input;

  const headline = customMessage?.trim() || buildDefaultInviteMessage(trip.name, inviterName);
  const lines: string[] = [headline];

  const details: string[] = [];
  if (includeDate) {
    const dateStr = formatTripDate(trip.tripDate);
    if (dateStr) details.push(`📅 ${dateStr}`);
  }
  if (!trip.isDemo && trip.shareCode) {
    details.push(`🔑 Join Code: *${trip.shareCode.toUpperCase()}*`);
    if (includeJoinLink) {
      details.push(`🔗 ${buildTripJoinUrl(trip.shareCode, joinBaseUrl)}`);
    }
  }

  if (details.length > 0) {
    lines.push('');
    lines.push(...details);
  }

  return lines.join('\n');
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatTripDate(date: any): string {
  if (!date) return '';
  let d: Date | null = null;
  if (date instanceof Date) d = date;
  else if (typeof date?.toDate === 'function') d = date.toDate();
  else if (typeof date?.seconds === 'number') d = new Date(date.seconds * 1000);
  else d = new Date(date);

  if (!d || isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
}

function displayName(user: AppUser | undefined, currentUserUid?: string): string {
  if (!user) return 'Member';
  if (currentUserUid && user.uid === currentUserUid) return user.name || 'You';
  return user.name || 'Member';
}

export function buildWhatsAppTripSummary(input: WhatsAppSummaryInput): string {
  const {
    trip,
    expenses,
    users,
    currentUserUid,
    includeCategories = true,
    includeUpiIds = true,
    includePaidSummary = true,
  } = input;

  const userMap = new Map(users.map(u => [u.uid, u]));
  const totalSpend = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const memberCount = trip.isDemo
    ? (trip.demoMembers?.length ?? 0) + (trip.members?.length ?? 0)
    : Math.max(trip.members?.length ?? 0, users.length);

  const lines: string[] = [];
  lines.push(`*${trip.name || 'Trip Summary'}*`);

  const dateStr = formatTripDate(trip.tripDate);
  const metaParts: string[] = [];
  if (dateStr) metaParts.push(`📅 ${dateStr}`);
  metaParts.push(`👥 ${memberCount} ${memberCount === 1 ? 'member' : 'members'}`);
  lines.push(metaParts.join(' | '));
  lines.push(`💰 Total Spend: ${formatInr(totalSpend)} (${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'})`);
  if (trip.budget && trip.budget > 0) {
    const pct = Math.round((totalSpend / trip.budget) * 100);
    lines.push(`🎯 Budget: ${formatInr(totalSpend)} / ${formatInr(trip.budget)} (${pct}% used)`);
  }

  if (includeCategories) {
    const categories = calculateCategoryTotals(expenses);
    if (categories.length > 0) {
      lines.push('');
      lines.push('*Category Breakdown*');
      for (const item of categories) {
        const meta = getCategoryMeta(item.category);
        lines.push(`• ${meta.emoji} ${meta.shortLabel}: ${formatInr(item.total)} (${item.percent}%)`);
      }
    }
  }

  if (includePaidSummary && expenses.length > 0) {
    const memberSummaries = calculateMemberBalanceSummaries(expenses, users.map(u => u.uid));
    if (memberSummaries.length > 0) {
      lines.push('');
      lines.push('*Who Paid What*');
      for (const m of memberSummaries) {
        const name = displayName(userMap.get(m.userId), currentUserUid);
        lines.push(`• ${name}: paid ${formatInr(m.totalPaid)} (share ${formatInr(m.totalShare)})`);
      }
    }
  }

  lines.push('');
  lines.push('*Who Owes Whom*');
  const settlements = calculateTripSettlements(expenses, {excludePaid: true});
  if (settlements.length === 0) {
    lines.push('✅ Everyone is all settled!');
  } else {
    for (const s of settlements) {
      const fromUser = userMap.get(s.from);
      const toUser = userMap.get(s.to);
      const fromName = displayName(fromUser, currentUserUid);
      const toName = displayName(toUser, currentUserUid);

      const explanation = buildPairwiseExplanation(expenses, s.from, s.to, {excludePaid: true});
      const expectedDirect = -explanation.directNet;
      const isSimplified = Math.abs(s.amount - expectedDirect) >= 1;

      const notes: string[] = [];
      if (explanation.directOffset > 0.01) {
        notes.push(`after ${formatInr(explanation.directOffset)} mutual offset`);
      } else if (isSimplified) {
        notes.push('simplified transfer');
      }
      if (includeUpiIds && toUser?.upiId) {
        notes.push(`UPI: ${toUser.upiId}`);
      }

      const suffix = notes.length > 0 ? ` (${notes.join(' · ')})` : '';
      lines.push(`• ${fromName} → ${toName}: ${formatInr(s.amount)}${suffix}`);
    }
  }

  if (!trip.isDemo && trip.shareCode) {
    lines.push('');
    lines.push(`Join code: ${trip.shareCode}`);
  }
  lines.push('Shared via Trip Splitwise');

  return lines.join('\n');
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

@Injectable({
  providedIn: 'root',
})
export class ShareSummaryService {
  buildSummary(input: WhatsAppSummaryInput): string {
    return buildWhatsAppTripSummary(input);
  }

  buildShareUrl(text: string): string {
    return buildWhatsAppUrl(text);
  }

  buildInviteMessage(input: TripInviteInput): string {
    return buildTripInviteMessage(input);
  }

  buildJoinUrl(shareCode: string, baseUrl?: string): string {
    return buildTripJoinUrl(shareCode, baseUrl);
  }
}
