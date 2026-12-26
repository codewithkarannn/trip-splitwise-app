import {Component, computed, input, output, signal} from '@angular/core';
import {DatePipe, DecimalPipe} from '@angular/common';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  LucideAngularModule,
  Receipt,
  Search,
  Users,
} from 'lucide-angular';
import {Expense} from '../../models/expense';
import {AppUser} from '../../models/app-user';
import {getCategoryMeta} from '../../constants/expense-categories';
import {getSplitTypeLabel} from '../../utils/expense-split';
import {calculateMemberBalanceSummaries} from '../../utils/settlement-calculator';
import {buildTripActivityLog, filterTripActivityLog, TripLogEntryType} from '../../utils/trip-log';

@Component({
  selector: 'app-trip-activity-log',
  imports: [
    DatePipe,
    DecimalPipe,
    LucideAngularModule,
  ],
  templateUrl: './trip-activity-log.html',
})
export class TripActivityLog {
  expenses = input.required<Expense[]>();
  users = input.required<AppUser[]>();
  currentUser = input.required<AppUser>();

  inspectExpense = output<Expense>();

  filterType = signal<'all' | TripLogEntryType>('all');
  filterUserId = signal<string>('');
  searchQuery = signal<string>('');
  expandedEntryId = signal<string | null>(null);

  protected readonly History = History;
  protected readonly Receipt = Receipt;
  protected readonly CheckCircle2 = CheckCircle2;
  protected readonly Search = Search;
  protected readonly ChevronDown = ChevronDown;
  protected readonly ChevronUp = ChevronUp;
  protected readonly Users = Users;

  getCategoryMeta = getCategoryMeta;
  getSplitTypeLabel = getSplitTypeLabel;

  private userMap = computed(() => new Map(this.users().map(u => [u.uid, u])));

  memberSummaries = computed(() =>
    calculateMemberBalanceSummaries(
      this.expenses(),
      this.users().map(u => u.uid)
    )
  );

  private allEntries = computed(() => buildTripActivityLog(this.expenses()));

  filteredEntries = computed(() =>
    filterTripActivityLog(this.allEntries(), {
      type: this.filterType(),
      userId: this.filterUserId(),
      search: this.searchQuery(),
    })
  );

  getUser(uid?: string): AppUser | undefined {
    if (!uid) return undefined;
    return this.userMap().get(uid);
  }

  getDisplayName(uid?: string): string {
    if (!uid) return 'Member';
    if (uid === this.currentUser()?.uid) return 'You';
    return this.getUser(uid)?.name || 'Member';
  }

  toggleExpand(id: string) {
    this.expandedEntryId.set(this.expandedEntryId() === id ? null : id);
  }

  onSearch(event: Event) {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }
}
