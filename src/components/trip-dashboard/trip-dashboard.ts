import {Component, computed, DestroyRef, inject, OnInit, signal} from '@angular/core';
import {TripService} from '../../services/trip-service';
import {Trip} from '../../models/trip';
import {ActivatedRoute, Router} from '@angular/router';
import {DatePipe, DecimalPipe} from '@angular/common';
import {ExpenseService} from '../../services/expense-service';
import {Expense, ExpenseCategory, SplitType} from '../../models/expense';
import {FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators} from '@angular/forms';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  Copy,
  Filter,
  History,
  LucideAngularModule,
  Pencil,
  Plus,
  Receipt,
  Search,
  Share2,
  SortAsc,
  SortDesc,
  Sparkles,
  StickyNote,
  Trash,
  UserPlus,
  Users,
  X
} from 'lucide-angular';
import {AuthService} from '../../services/auth-service';
import {AppUser} from '../../models/app-user';
import {takeUntilDestroyed, toObservable} from '@angular/core/rxjs-interop';
import {filter, Subscription, take} from 'rxjs';
import {TripSettlements} from '../trip-settlements/trip-settlements';
import {TripActivityLog} from '../trip-activity-log/trip-activity-log';
import {TripBudgetMeter} from '../trip-budget-meter/trip-budget-meter';
import {TripItinerary} from '../trip-planner/trip-itinerary/trip-itinerary';
import {TripPackingList} from '../trip-planner/trip-packing-list/trip-packing-list';
import {TripNotes} from '../trip-planner/trip-notes/trip-notes';
import {TripInviteModal} from '../shared/trip-invite-modal/trip-invite-modal';
import {UpiPayment} from '../upi-payment/upi-payment';
import {ItineraryItem} from '../../models/trip-planner';
import {EXPENSE_CATEGORIES, getCategoryMeta} from '../../constants/expense-categories';
import {
  computeSplits,
  getMemberShare,
  getPositiveParticipants,
  getSplitTypeLabel,
  isPersonalExpenseFor,
  roundCurrency,
  validateSplits,
} from '../../utils/expense-split';
import {calculateCategoryTotals, isMemberPaidInExpense} from '../../utils/settlement-calculator';
import {ShareSummaryService} from '../../services/share-summary-service';
import {DemoTripService} from '../../services/demo-trip-service';

interface TransactionSplitMemberEntry {
  user: AppUser;
  hasPaid: boolean;
  isPayer: boolean;
  shareAmount: number;
  splitDetail?: string;
  paidAt?: string;
  markedByName?: string;
}

@Component({
  selector: 'app-trip-dashboard',
  imports: [
    TripSettlements,
    TripActivityLog,
    TripBudgetMeter,
    TripItinerary,
    TripPackingList,
    TripNotes,
    TripInviteModal,
    DatePipe,
    FormsModule,
    LucideAngularModule,
    ReactiveFormsModule,
    DecimalPipe,
    UpiPayment,
  ],
  templateUrl: './trip-dashboard.html',
  styleUrl: './trip-dashboard.css',
})
export class TripDashboard implements OnInit {
  expenseForm!: FormGroup;
  editingExpenseId = signal<string | null>(null);
  isEditMode = signal<boolean>(false);
  tripDetails = signal<Trip>({} as Trip);
  currentUser = signal<AppUser>({} as AppUser);
  tripExpenses = signal<Expense[]>([]);
  totalExpense = signal<number>(0);
  connectedUserDetails = signal<AppUser[]>([]);
  selectedExpenseId = signal<string | null>(null);
  transactionSplitMembers = signal<TransactionSplitMemberEntry[]>([]);
  activeTransactionExpense = signal<Expense | null>(null);

  // Filters & sorting
  filterDateFrom = signal<string>('');
  filterDateTo = signal<string>('');
  filterPaidBy = signal<string>('');
  filterCategory = signal<ExpenseCategory | ''>('');
  filterMinAmount = signal<number | null>(null);
  filterMaxAmount = signal<number | null>(null);
  filterPaymentStatus = signal<'all' | 'paid' | 'unpaid'>('all');
  filterSplitMember = signal<string>('');
  showFilters = signal<boolean>(false);
  sortBy = signal<'date' | 'amount' | 'title'>('date');
  sortDir = signal<'asc' | 'desc'>('desc');

  // Custom split state
  splitType = signal<SplitType>('equal');
  splitValues = signal<Record<string, number>>({});
  formAmount = signal<number>(0);
  selectedSplitMemberIds = signal<string[]>([]);
  splitError = signal<string | null>(null);

  // UPI modal
  showUpiModal = signal(false);
  upiExpense = signal<Expense | null>(null);
  upiPayer = signal<AppUser | null>(null);

  // WhatsApp share modal
  showShareModal = signal(false);
  shareIncludeCategories = signal(true);
  shareIncludeUpiIds = signal(true);
  shareIncludePaidSummary = signal(true);
  shareCopied = signal(false);
  showInviteModal = signal(false);

  // View tab: My Expenses | All Expenses | Activity Log | Planner
  activeView = signal<'mine' | 'all' | 'log' | 'planner'>('mine');
  activePlannerTab = signal<'itinerary' | 'packing' | 'notes'>('itinerary');

  // Demo deletion state
  isDeletingDemo = signal(false);

  readonly categories = EXPENSE_CATEGORIES;
  readonly splitTypeOptions: {label: string; value: SplitType}[] = [
    {label: 'Equal', value: 'equal'},
    {label: 'Exact ₹', value: 'exact'},
    {label: 'Percent %', value: 'percentage'},
    {label: 'Shares', value: 'shares'},
  ];

  sortFields: {label: string; value: 'date' | 'amount' | 'title'}[] = [
    {label: 'Date', value: 'date'},
    {label: 'Amount', value: 'amount'},
    {label: 'Title', value: 'title'}
  ];

  tripService = inject(TripService);
  authService = inject(AuthService);
  expenseService = inject(ExpenseService);
  shareSummaryService = inject(ShareSummaryService);
  demoTripService = inject(DemoTripService);
  route = inject(ActivatedRoute);
  routeLink = inject(Router);
  private destroyRef = inject(DestroyRef);
  private fb = inject(FormBuilder);

  private usersSub?: Subscription;
  private expensesSub?: Subscription;
  private lastLoadedMemberKey = '';

  searchQuery = signal<string>('');
  allTripExpenses = signal<Expense[]>([]);

  categoryTotals = computed(() => calculateCategoryTotals(this.allTripExpenses()));

  shareSummaryText = computed(() => {
    const trip = this.tripDetails();
    if (!trip?.id) return '';
    return this.shareSummaryService.buildSummary({
      trip,
      expenses: this.allTripExpenses(),
      users: this.connectedUserDetails(),
      currentUserUid: this.currentUser()?.uid,
      includeCategories: this.shareIncludeCategories(),
      includeUpiIds: this.shareIncludeUpiIds(),
      includePaidSummary: this.shareIncludePaidSummary(),
    });
  });

  shareWhatsAppUrl = computed(() =>
    this.shareSummaryService.buildShareUrl(this.shareSummaryText())
  );

  splitPreview = computed(() => {
    const type = this.splitType();
    const amount = Number(this.formAmount()) || 0;
    const ids = this.selectedSplitMemberIds();
    const values = this.splitValues();
    const entries = ids.map(userId => ({userId, value: values[userId] ?? 0}));
    return computeSplits(amount, type, entries);
  });

  splitValidation = computed(() => {
    const type = this.splitType();
    const amount = Number(this.formAmount()) || 0;
    const ids = this.selectedSplitMemberIds();
    const values = this.splitValues();
    const entries = ids.map(userId => ({userId, value: values[userId] ?? 0}));
    return validateSplits(amount, type, entries);
  });

  protected readonly Receipt = Receipt;
  protected readonly Users = Users;
  protected readonly Calendar = Calendar;
  protected readonly Plus = Plus;
  protected readonly Search = Search;
  protected readonly SortAsc = SortAsc;
  protected readonly SortDesc = SortDesc;
  protected readonly ArrowUpDown = ArrowUpDown;
  protected readonly X = X;
  protected readonly Filter = Filter;
  protected readonly AlertCircle = AlertCircle;
  protected readonly Pencil = Pencil;
  protected readonly ArrowLeft = ArrowLeft;
  protected readonly Share2 = Share2;
  protected readonly Copy = Copy;
  protected readonly Check = Check;
  protected readonly History = History;
  protected readonly CalendarDays = CalendarDays;
  protected readonly CheckSquare = CheckSquare;
  protected readonly StickyNote = StickyNote;
  protected readonly Sparkles = Sparkles;
  protected readonly Trash = Trash;
  protected readonly UserPlus = UserPlus;

  constructor() {
    toObservable(this.authService._user).pipe(
      filter(user => !!user),
      take(1),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(user => {
      this.currentUser.set(user!);
      this.initForm();

      const tripId = this.route.snapshot.queryParamMap.get('id');
      if (tripId) {
        this.getTripDetails(tripId);
      }
    });
  }

  ngOnInit() {}

  getCategoryMeta = getCategoryMeta;
  getSplitTypeLabel = getSplitTypeLabel;

  onSearch(event: Event) {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  clearFilters() {
    this.filterDateFrom.set('');
    this.filterDateTo.set('');
    this.filterPaidBy.set('');
    this.filterCategory.set('');
    this.filterMinAmount.set(null);
    this.filterMaxAmount.set(null);
    this.filterSplitMember.set('');
    this.filterPaymentStatus.set('all');
  }

  canModifyExpense(expense: Expense): boolean {
    const uid = this.currentUser()?.uid;
    if (!uid) return false;
    if (expense.paidBy === uid) return true;
    return !!this.tripDetails().isDemo && this.tripDetails().createdBy === uid;
  }

  openAddExpenseModal() {
    this.isEditMode.set(false);
    this.editingExpenseId.set(null);
    this.resetExpenseForm();
    const modal = document.getElementById('create_expense_modal') as HTMLDialogElement;
    modal?.showModal();
  }

  onLogItineraryExpense(item: ItineraryItem) {
    this.isEditMode.set(false);
    this.editingExpenseId.set(null);
    this.resetExpenseForm();
    const est = item.estimatedCost && item.estimatedCost > 0 ? item.estimatedCost : 0;
    this.expenseForm.patchValue({
      title: item.title,
      amount: est,
      category: 'activities',
      notes: item.location ? `${item.location}${item.notes ? ' — ' + item.notes : ''}` : (item.notes || ''),
    });
    this.formAmount.set(est);
    const modal = document.getElementById('create_expense_modal') as HTMLDialogElement;
    modal?.showModal();
  }

  openEditDialog(expense: Expense) {
    if (!this.canModifyExpense(expense)) return;
    this.isEditMode.set(true);
    this.editingExpenseId.set(expense.id!);
    this.splitError.set(null);

    const parsedDate = this.parseDateValue(expense.date);
    const dateStr = (parsedDate ?? new Date()).toISOString().split('T')[0];

    this.expenseForm.patchValue({
      title: expense.title,
      amount: expense.amount,
      date: dateStr,
      category: expense.category ?? 'other',
      notes: expense.notes || '',
      members: expense.members || [],
      paidBy: expense.paidBy,
    });

    this.formAmount.set(Number(expense.amount) || 0);
    const type: SplitType = expense.splitType ?? 'equal';
    this.splitType.set(type);

    const memberIds = expense.splits?.length
      ? Array.from(new Set(expense.splits.filter(s => s.amount > 0 || (s.value ?? 0) > 0).map(s => s.userId)))
      : Array.from(new Set(expense.members ?? []));

    this.selectedSplitMemberIds.set(memberIds);
    this.expenseForm.get('members')?.setValue(memberIds);

    const values: Record<string, number> = {};
    if (expense.splits?.length) {
      for (const s of expense.splits) {
        if (type === 'exact') values[s.userId] = s.amount;
        else if (type === 'percentage') values[s.userId] = s.value ?? roundCurrency((s.amount / expense.amount) * 100);
        else if (type === 'shares') values[s.userId] = s.value ?? 1;
      }
    }
    this.splitValues.set(values);

    const modal = document.getElementById('create_expense_modal') as HTMLDialogElement;
    modal?.showModal();
  }

  openUpiPayment(expense: Expense) {
    const payer = this.getUser(expense.paidBy);
    if (!payer) return;
    this.upiExpense.set(expense);
    this.upiPayer.set(payer);
    this.showUpiModal.set(true);
  }

  onUpiPaid(expense: Expense) {
    this.markAsPaid(expense);
    this.showUpiModal.set(false);
  }

  openShareModal() {
    this.shareCopied.set(false);
    this.showShareModal.set(true);
  }

  copyShareSummary() {
    navigator.clipboard.writeText(this.shareSummaryText()).then(() => {
      this.shareCopied.set(true);
      setTimeout(() => this.shareCopied.set(false), 2000);
    });
  }

  hasActiveFilters() {
    return this.filterDateFrom() || this.filterDateTo() ||
      this.filterPaidBy() || this.filterCategory() ||
      this.filterMinAmount() !== null ||
      this.filterMaxAmount() !== null || this.filterSplitMember() ||
      this.filterPaymentStatus() !== 'all';
  }

  filteredExpenses() {
    const q = this.searchQuery().toLowerCase().trim();
    const field = this.sortBy();
    const dir = this.sortDir();
    const catFilter = this.filterCategory();

    const source = this.activeView() === 'all' ? this.allTripExpenses() : this.tripExpenses();
    const results = source.filter(e => {
      if (q && !(
        e.title?.toLowerCase().includes(q) ||
        e.notes?.toLowerCase().includes(q) ||
        e.amount?.toString().includes(q) ||
        getCategoryMeta(e.category).label.toLowerCase().includes(q)
      )) return false;

      if (catFilter && (e.category ?? 'other') !== catFilter) return false;

      const eDate = new Date(e.date).getTime();
      if (this.filterDateFrom() && eDate < new Date(this.filterDateFrom()).getTime()) return false;
      if (this.filterDateTo() && eDate > new Date(this.filterDateTo()).getTime()) return false;

      if (this.filterPaidBy() && e.paidBy !== this.filterPaidBy()) return false;

      if (this.filterMinAmount() !== null && e.amount < this.filterMinAmount()!) return false;
      if (this.filterMaxAmount() !== null && e.amount > this.filterMaxAmount()!) return false;

      if (this.filterPaymentStatus() !== 'all') {
        const paid = this.hasUserPaid(e);
        if (this.filterPaymentStatus() === 'paid' && !paid) return false;
        if (this.filterPaymentStatus() === 'unpaid' && paid) return false;
      }

      if (this.filterSplitMember()) {
        const participants = getPositiveParticipants(e);
        if (!participants.includes(this.filterSplitMember())) return false;
      }

      return true;
    });

    return results.sort((a, b) => {
      let valA: any;
      let valB: any;
      if (field === 'amount') {
        valA = a.amount;
        valB = b.amount;
      } else if (field === 'title') {
        valA = a.title?.toLowerCase();
        valB = b.title?.toLowerCase();
      } else {
        valA = new Date(a.date).getTime();
        valB = new Date(b.date).getTime();
      }

      if (valA < valB) return dir === 'asc' ? -1 : 1;
      if (valA > valB) return dir === 'asc' ? 1 : -1;
      return 0;
    });
  }

  initForm() {
    const current = this.currentUser()?.uid ?? null;

    this.expenseForm = this.fb.group({
      title: ['', [Validators.required, Validators.minLength(3)]],
      amount: [0, [Validators.required, Validators.min(1)]],
      date: [new Date().toISOString().split('T')[0], Validators.required],
      category: ['other' as ExpenseCategory],
      paidBy: [current, Validators.required],
      members: [[current].filter(Boolean)],
      notes: ['']
    });

    this.selectedSplitMemberIds.set(current ? [current] : []);
    this.expenseForm.get('amount')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(val => {
        this.formAmount.set(Number(val) || 0);
        this.splitError.set(null);
      });
  }

  toggleSort(field: 'date' | 'amount' | 'title') {
    if (this.sortBy() === field) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortBy.set(field);
      this.sortDir.set('desc');
    }
  }

  resetExpenseForm() {
    const current = this.currentUser()?.uid;
    this.expenseForm.reset({
      title: '',
      amount: 0,
      date: new Date().toISOString().split('T')[0],
      category: 'other',
      paidBy: current,
      members: current ? [current] : [],
      notes: ''
    });
    this.formAmount.set(0);
    this.splitType.set('equal');
    this.splitValues.set({});
    this.selectedSplitMemberIds.set(current ? [current] : []);
    this.splitError.set(null);
  }

  setSplitType(type: SplitType) {
    this.splitType.set(type);
    this.splitError.set(null);

    const payer = this.expenseForm.get('paidBy')?.value || this.currentUser()?.uid;
    let ids = this.selectedSplitMemberIds();
    if (type === 'equal' && payer && !ids.includes(payer)) {
      ids = [payer, ...ids];
      this.selectedSplitMemberIds.set(ids);
      this.expenseForm.get('members')?.setValue(ids);
    }

    if (!ids.length) return;

    const total = Number(this.formAmount()) || 0;
    const nextValues: Record<string, number> = {};

    if (type === 'exact') {
      const equal = computeSplits(total, 'equal', ids.map(userId => ({userId})));
      for (const s of equal) nextValues[s.userId] = s.amount;
    } else if (type === 'percentage') {
      const pctSplits = computeSplits(100, 'equal', ids.map(userId => ({userId})));
      for (const s of pctSplits) nextValues[s.userId] = s.amount;
    } else if (type === 'shares') {
      for (const uid of ids) nextValues[uid] = 1;
    }

    this.splitValues.set(nextValues);
  }

  updateSplitValue(uid: string, raw: string | number) {
    const value = raw === '' ? 0 : Math.max(0, Number(raw) || 0);
    this.splitValues.update(prev => ({...prev, [uid]: value}));
    this.splitError.set(null);

    // Automatically include member if a positive custom value is typed
    if (value > 0 && !this.selectedSplitMemberIds().includes(uid)) {
      const nextIds = [...this.selectedSplitMemberIds(), uid];
      this.selectedSplitMemberIds.set(nextIds);
      this.expenseForm.get('members')?.setValue(nextIds);
    }
  }

  getSplitValue(uid: string): number {
    return this.splitValues()[uid] ?? 0;
  }

  getPreviewShareFor(uid: string): number {
    const entry = this.splitPreview().find(s => s.userId === uid);
    return entry?.amount ?? 0;
  }

  getTripDetails(id: string) {
    this.tripService.getTripById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(trip => {
        if (!trip) return;
        this.tripDetails.set(trip);
        this.tripService.ensureInviteDoc(trip);
        if (trip.isDemo && !trip.demoPlannerSeeded) {
          this.demoTripService.ensureDemoPlannerData(trip, this.currentUser());
        }

        const memberKey = (trip.members ?? []).slice().sort().join(',');
        if (memberKey !== this.lastLoadedMemberKey) {
          this.lastLoadedMemberKey = memberKey;
          this.getAllUsers(trip.members, trip.demoMembers ?? []);
        } else if (trip.demoMembers?.length) {
          this.mergeDemoMembers(trip.demoMembers);
        }

        if (!this.expensesSub) {
          this.getAllExpenses(id);
        }
      });
  }

  getAllUsers(userIds: string[], demoMembers: AppUser[] = []) {
    this.usersSub?.unsubscribe();
    this.usersSub = this.authService.getUsersByIds(userIds)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(users => {
        const merged = new Map<string, AppUser>();
        for (const u of [...users, ...demoMembers]) {
          merged.set(u.uid, u);
        }
        this.connectedUserDetails.set(Array.from(merged.values()));
      });
  }

  private mergeDemoMembers(demoMembers: AppUser[]) {
    const merged = new Map<string, AppUser>();
    for (const u of [...this.connectedUserDetails(), ...demoMembers]) {
      merged.set(u.uid, u);
    }
    this.connectedUserDetails.set(Array.from(merged.values()));
  }

  getAllExpenses(tripId: string) {
    this.expensesSub?.unsubscribe();
    this.expensesSub = this.expenseService.getExpenses(tripId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(expenses => {
        if (!expenses) return;

        const currentUserId = this.currentUser()?.uid;
        this.allTripExpenses.set(expenses);

        const mine = expenses.filter(e => {
          const participants = getPositiveParticipants(e);
          return participants.includes(currentUserId) || e.paidBy === currentUserId;
        });

        this.tripExpenses.set(mine);

        this.totalExpense.set(
          mine.reduce((sum, e) => sum + this.getUserShare(e), 0)
        );

        // Keep open Split Breakdown modal synced if an expense updates in real time
        const activeExp = this.activeTransactionExpense();
        if (activeExp?.id) {
          const refreshed = expenses.find(e => e.id === activeExp.id);
          if (refreshed) {
            this.populateTransactionSplitMembers(refreshed);
          }
        }
      });
  }

  async addExpense() {
    if (this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      return;
    }

    const isDemo = !!this.tripDetails().isDemo;
    const payer = isDemo
      ? (this.expenseForm.value.paidBy || this.currentUser().uid)
      : (this.isEditMode()
        ? (this.tripExpenses().find(e => e.id === this.editingExpenseId())?.paidBy
          ?? this.currentUser().uid)
        : this.currentUser().uid);

    const amount = roundCurrency(Number(this.expenseForm.value.amount) || 0);
    const type = this.splitType();

    let participantIds = Array.from(new Set(this.selectedSplitMemberIds()));
    if (type === 'equal') {
      participantIds = Array.from(new Set([...participantIds, payer]));
    }

    const values = this.splitValues();
    const entries = participantIds.map(userId => ({
      userId,
      value: values[userId] ?? 0,
    }));

    const validation = validateSplits(amount, type, entries);
    if (!validation.valid) {
      this.splitError.set(validation.error ?? 'Please check the split values.');
      return;
    }

    const splits = computeSplits(amount, type, entries);
    const activeMembers = Array.from(
      new Set(splits.filter(s => s.amount > 0.001).map(s => s.userId))
    );

    const existingExpense = this.isEditMode()
      ? this.allTripExpenses().find(e => e.id === this.editingExpenseId())
      : undefined;
    const existingSettlementMap = new Map(
      (existingExpense?.settlements ?? []).map(s => [s.userId, s])
    );

    const settlements = activeMembers.map(uid => {
      if (uid === payer) return {userId: uid, paid: true};
      const prev = existingSettlementMap.get(uid);
      if (!prev) return {userId: uid, paid: false};
      return prev;
    });

    const expenseData = {
      title: this.expenseForm.value.title,
      amount,
      date: this.expenseForm.value.date,
      category: (this.expenseForm.value.category ?? 'other') as ExpenseCategory,
      notes: this.expenseForm.value.notes || '',
      members: activeMembers,
      tripId: this.tripDetails().id!,
      paidBy: payer,
      splitType: type,
      splits,
      settlements,
    };

    if (this.isEditMode()) {
      await this.expenseService.updateExpense(
        this.tripDetails().id!,
        this.editingExpenseId()!,
        expenseData
      );
    } else {
      await this.expenseService.addExpense({
        ...expenseData,
        createdAt: new Date(),
      });
    }

    this.closeExpenseModal();
  }

  hasUserPaid(expense: Expense): boolean {
    const uid = this.currentUser()?.uid;
    if (!uid) return false;
    if (isPersonalExpenseFor(expense)) return true;
    if (expense.paidBy === uid) return true;

    const participants = getPositiveParticipants(expense);
    if (!participants.includes(uid)) return true;

    return isMemberPaidInExpense(expense, uid);
  }

  markAsPaid(expense: Expense, targetUserId?: string) {
    const actorUid = this.currentUser()?.uid;
    const uid = targetUserId ?? actorUid;
    if (!uid || !actorUid) return;

    const paidAt = new Date().toISOString();
    const participants = getPositiveParticipants(expense);
    const existing = expense.settlements?.length
      ? expense.settlements
      : participants.map(memberId => ({
        userId: memberId,
        paid: memberId === expense.paidBy,
      }));

    const found = existing.some(s => s.userId === uid);
    const updated = found
      ? existing.map(s => (s.userId === uid ? {...s, paid: true, paidAt, markedBy: actorUid} : s))
      : [...existing, {userId: uid, paid: true, paidAt, markedBy: actorUid}];

    this.expenseService.updateExpense(expense.tripId, expense.id!, {settlements: updated});
  }

  isUserInvolvedInExpense(expense: Expense): boolean {
    const uid = this.currentUser()?.uid;
    if (!uid) return false;
    return expense.paidBy === uid || getPositiveParticipants(expense).includes(uid);
  }

  closeExpenseModal() {
    this.isEditMode.set(false);
    this.editingExpenseId.set(null);
    this.resetExpenseForm();
    const modal = document.getElementById('create_expense_modal') as HTMLDialogElement;
    modal?.close();
  }

  isMemberSelected(uid: string): boolean {
    return this.selectedSplitMemberIds().includes(uid);
  }

  onMemberToggle(uid: string, event: Event) {
    const checkbox = event.target as HTMLInputElement;
    const current = this.selectedSplitMemberIds();
    const updated = checkbox.checked
      ? Array.from(new Set([...current, uid]))
      : current.filter(id => id !== uid);

    this.selectedSplitMemberIds.set(updated);
    this.expenseForm.get('members')?.setValue(updated);

    if (checkbox.checked && this.splitType() === 'shares' && !this.splitValues()[uid]) {
      this.splitValues.update(prev => ({...prev, [uid]: 1}));
    }
    this.splitError.set(null);
  }

  getSplitExpenseSortedMembers(memberIds: string[]): string[] {
    const currentUid = this.currentUser()?.uid;
    if (!currentUid) return memberIds;
    return [
      ...memberIds.filter(id => id === currentUid),
      ...memberIds.filter(id => id !== currentUid),
    ];
  }

  getUser(uid: string): AppUser | undefined {
    return this.connectedUserDetails().find(u => u.uid === uid);
  }

  openDeleteDialog(expense: Expense) {
    if (!this.canModifyExpense(expense) || !expense.id) return;
    this.selectedExpenseId.set(expense.id);
    const modal = document.getElementById('delete_expense_modal') as HTMLDialogElement;
    modal?.showModal();
  }

  deleteExpense() {
    const tripId = this.tripDetails().id;
    const expenseId = this.selectedExpenseId();
    if (!tripId || !expenseId) return;

    this.expenseService.deleteExpense(tripId, expenseId).then(() => {
      const modal = document.getElementById('delete_expense_modal') as HTMLDialogElement;
      modal?.close();
    });
  }

  async deleteDemoTrip() {
    const trip = this.tripDetails();
    if (!trip?.id || !trip.isDemo || this.isDeletingDemo()) return;
    this.isDeletingDemo.set(true);
    try {
      await this.tripService.deleteTrip(trip.id);
      this.routeLink.navigate(['/dashboard']);
    } finally {
      this.isDeletingDemo.set(false);
    }
  }

  isAllSelected(): boolean {
    const targets = this.splitType() === 'equal'
      ? this.connectedUserDetails().filter(u => u.uid !== this.currentUser()?.uid).map(u => u.uid)
      : this.connectedUserDetails().map(u => u.uid);

    const selected = this.selectedSplitMemberIds();
    return targets.length > 0 && targets.every(uid => selected.includes(uid));
  }

  goBack() {
    this.routeLink.navigate(['/dashboard']);
  }

  toggleSelectAll() {
    const currentUid = this.currentUser()?.uid;
    const allIds = this.connectedUserDetails().map(u => u.uid);

    if (this.isAllSelected()) {
      const next = this.splitType() === 'equal' && currentUid ? [currentUid] : [];
      this.selectedSplitMemberIds.set(next);
      this.expenseForm.get('members')?.setValue(next);
    } else {
      const next = Array.from(new Set(currentUid ? [currentUid, ...allIds] : allIds));
      this.selectedSplitMemberIds.set(next);
      this.expenseForm.get('members')?.setValue(next);
      if (this.splitType() === 'shares') {
        const values = {...this.splitValues()};
        for (const uid of next) {
          if (!values[uid]) values[uid] = 1;
        }
        this.splitValues.set(values);
      }
    }
    this.splitError.set(null);
  }

  getUserShare(expense: Expense): number {
    const currentUserId = this.currentUser()?.uid;
    if (!currentUserId) return 0;
    return getMemberShare(expense, currentUserId);
  }

  isPersonalExpense(expense: Expense): boolean {
    return isPersonalExpenseFor(expense, this.currentUser()?.uid);
  }

  getPositiveParticipants(expense: Expense): string[] {
    return getPositiveParticipants(expense);
  }

  parseDateValue(date: any): Date | null {
    if (!date) return null;
    if (date instanceof Date) return date;
    if (typeof date?.toDate === 'function') return date.toDate();
    if (typeof date?.seconds === 'number') return new Date(date.seconds * 1000);
    const parsed = new Date(date);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  protected openTransactionSplit(expense: Expense) {
    this.populateTransactionSplitMembers(expense);
    const modal = document.getElementById('transaction_members_modal') as HTMLDialogElement;
    modal?.showModal();
  }

  private populateTransactionSplitMembers(expense: Expense) {
    this.activeTransactionExpense.set(expense);
    const participants = getPositiveParticipants(expense);
    const settlementMap = new Map(
      (expense.settlements ?? []).map(s => [s.userId, s])
    );

    const sorted = participants
      .map(id => this.getUser(id))
      .filter(Boolean) as AppUser[];

    sorted.sort((a, b) => (a?.name ?? '').localeCompare(b?.name ?? ''));

    this.transactionSplitMembers.set(
      sorted.map(user => {
        const shareAmount = getMemberShare(expense, user.uid);
        const rawSplit = expense.splits?.find(s => s.userId === user.uid);
        const settlement = settlementMap.get(user.uid);
        let splitDetail: string | undefined;
        if (expense.splitType === 'percentage' && rawSplit?.value !== undefined) {
          splitDetail = `${rawSplit.value}%`;
        } else if (expense.splitType === 'shares' && rawSplit?.value !== undefined) {
          splitDetail = `${rawSplit.value} ${rawSplit.value === 1 ? 'share' : 'shares'}`;
        }

        const markedByUser = settlement?.markedBy && settlement.markedBy !== user.uid
          ? this.getUser(settlement.markedBy)
          : undefined;

        return {
          user,
          isPayer: user.uid === expense.paidBy,
          hasPaid: isMemberPaidInExpense(expense, user.uid),
          shareAmount,
          splitDetail,
          paidAt: settlement?.paidAt,
          markedByName: markedByUser
            ? (markedByUser.uid === this.currentUser()?.uid ? 'You' : markedByUser.name || 'Member')
            : undefined,
        };
      })
    );
  }

  protected onCloseTransactionSplitMembersModal() {
    const modal = document.getElementById('transaction_members_modal') as HTMLDialogElement;
    modal?.close();
    this.transactionSplitMembers.set([]);
    this.activeTransactionExpense.set(null);
  }
}
