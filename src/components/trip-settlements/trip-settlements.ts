import {Component, computed, input, signal} from '@angular/core';
import {Expense} from '../../models/expense';
import {AppUser} from '../../models/app-user';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  LucideAngularModule,
  X
} from 'lucide-angular';
import {DatePipe, DecimalPipe} from '@angular/common';
import {
  buildPairwiseExplanation,
  calculateTripSettlements,
  findCanceledPairs,
  PairwiseExplanation,
} from '../../utils/settlement-calculator';

interface SettlementBreakdownEntry {
  user: AppUser;
  amount: number;
  directAmount: number;
  directOffset: number;
  hasMutualOffset: boolean;
  isSimplifiedAdjustment: boolean;
  simplificationDelta: number;
  noDirectBill: boolean;
  explanation: PairwiseExplanation;
}

interface CanceledPairEntry {
  user: AppUser;
  explanation: PairwiseExplanation;
}

@Component({
  selector: 'app-trip-settlements',
  imports: [
    LucideAngularModule,
    DecimalPipe,
    DatePipe,
  ],
  templateUrl: './trip-settlements.html',
  styleUrl: './trip-settlements.css',
})
export class TripSettlements {
  expenses = input.required<Expense[]>();
  currentUser = input.required<AppUser>();
  getUser = input.required<(uid: string) => AppUser | undefined>();

  showModal = signal<'owe' | 'owed' | null>(null);
  expandedPeerId = signal<string | null>(null);
  showCanceledPairs = signal(false);

  protected readonly IndianRupee = IndianRupee;
  protected readonly X = X;
  protected readonly ChevronDown = ChevronDown;
  protected readonly ChevronUp = ChevronUp;
  protected readonly ArrowLeftRight = ArrowLeftRight;
  protected readonly CheckCircle2 = CheckCircle2;

  private settlements = computed(() =>
    calculateTripSettlements(this.expenses(), {excludePaid: true})
  );

  owedBreakdown = computed<SettlementBreakdownEntry[]>(() => {
    const me = this.currentUser()?.uid;
    if (!me) return [];

    return this.settlements()
      .filter(s => s.from === me)
      .map(s => this.buildEntry(me, s.to, s.amount, 'owe'))
      .filter((e): e is SettlementBreakdownEntry => !!e && e.amount > 0);
  });

  owedToMeBreakdown = computed<SettlementBreakdownEntry[]>(() => {
    const me = this.currentUser()?.uid;
    if (!me) return [];

    return this.settlements()
      .filter(s => s.to === me)
      .map(s => this.buildEntry(me, s.from, s.amount, 'owed'))
      .filter((e): e is SettlementBreakdownEntry => !!e && e.amount > 0);
  });

  canceledPairs = computed<CanceledPairEntry[]>(() => {
    const me = this.currentUser()?.uid;
    if (!me) return [];

    return findCanceledPairs(this.expenses(), me, {excludePaid: true})
      .map(explanation => {
        const user = this.getUser()(explanation.peerUid);
        return user ? {user, explanation} : null;
      })
      .filter((e): e is CanceledPairEntry => !!e);
  });

  totalOwed = computed(() =>
    this.owedBreakdown().reduce((sum, e) => sum + e.amount, 0)
  );

  totalOwedToMe = computed(() =>
    this.owedToMeBreakdown().reduce((sum, e) => sum + e.amount, 0)
  );

  openModal(kind: 'owe' | 'owed') {
    this.expandedPeerId.set(null);
    this.showCanceledPairs.set(false);
    this.showModal.set(kind);
  }

  closeModal() {
    this.showModal.set(null);
    this.expandedPeerId.set(null);
  }

  toggleExpand(peerUid: string) {
    this.expandedPeerId.set(this.expandedPeerId() === peerUid ? null : peerUid);
  }

  private buildEntry(
    me: string,
    peerUid: string,
    simplifiedAmount: number,
    direction: 'owe' | 'owed'
  ): SettlementBreakdownEntry | null {
    const user = this.getUser()(peerUid);
    if (!user) return null;

    const explanation = buildPairwiseExplanation(this.expenses(), me, peerUid, {excludePaid: true});
    // Expected direct balance signed toward this side of the modal
    const signedDirect = direction === 'owe' ? -explanation.directNet : explanation.directNet;
    const directAmount = Math.round(signedDirect);
    const simplificationDelta = Math.round(simplifiedAmount - signedDirect);
    const noDirectBill = explanation.totalIOwe <= 0.01 && explanation.totalTheyOwe <= 0.01;
    const isSimplifiedAdjustment = !noDirectBill && Math.abs(simplificationDelta) >= 1;

    return {
      user,
      amount: simplifiedAmount,
      directAmount,
      directOffset: Math.round(explanation.directOffset),
      hasMutualOffset: explanation.directOffset > 0.01,
      isSimplifiedAdjustment,
      simplificationDelta,
      noDirectBill,
      explanation,
    };
  }
}
