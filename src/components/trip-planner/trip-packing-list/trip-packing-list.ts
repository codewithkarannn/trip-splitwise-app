import {Component, computed, DestroyRef, effect, inject, input, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subscription} from 'rxjs';
import {CheckSquare, LucideAngularModule, Plus, Sparkles, Trash} from 'lucide-angular';
import {
  PACKING_CATEGORIES,
  PACKING_STARTER_PACKS,
  PackingCategory,
  PackingItem,
} from '../../../models/trip-planner';
import {AppUser} from '../../../models/app-user';
import {TripPlannerService} from '../../../services/trip-planner-service';

type PackingFilter = 'all' | 'unpacked' | 'packed' | 'mine';

@Component({
  selector: 'app-trip-packing-list',
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './trip-packing-list.html',
})
export class TripPackingList {
  tripId = input.required<string>();
  users = input.required<AppUser[]>();
  currentUser = input.required<AppUser>();

  private plannerService = inject(TripPlannerService);
  private destroyRef = inject(DestroyRef);
  private sub?: Subscription;

  items = signal<PackingItem[]>([]);
  loading = signal(true);
  filter = signal<PackingFilter>('all');

  newLabel = signal('');
  newCategory = signal<PackingCategory>('essentials');
  newQuantity = signal(1);
  newAssignee = signal<string>('');
  isAdding = signal(false);

  readonly categories = PACKING_CATEGORIES;
  readonly starterPacks = PACKING_STARTER_PACKS;

  protected readonly CheckSquare = CheckSquare;
  protected readonly Plus = Plus;
  protected readonly Trash = Trash;
  protected readonly Sparkles = Sparkles;

  private userMap = computed(() => new Map(this.users().map(u => [u.uid, u])));

  packedCount = computed(() => this.items().filter(i => i.packed).length);
  progressPercent = computed(() => {
    const total = this.items().length;
    return total ? Math.round((this.packedCount() / total) * 100) : 0;
  });

  filteredGroups = computed(() => {
    const f = this.filter();
    const myUid = this.currentUser()?.uid;
    const filtered = this.items().filter(item => {
      if (f === 'unpacked') return !item.packed;
      if (f === 'packed') return item.packed;
      if (f === 'mine') return item.assignedTo === myUid;
      return true;
    });

    const grouped = new Map<PackingCategory, PackingItem[]>();
    for (const item of filtered) {
      const list = grouped.get(item.category) ?? [];
      list.push(item);
      grouped.set(item.category, list);
    }

    return this.categories
      .filter(c => grouped.has(c.id))
      .map(c => ({meta: c, items: grouped.get(c.id)!}));
  });

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (!id) return;
      this.sub?.unsubscribe();
      this.loading.set(true);
      this.sub = this.plannerService.getPackingItems(id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: data => {
            this.items.set(data);
            this.loading.set(false);
          },
          error: () => this.loading.set(false),
        });
    });
  }

  getUser(uid?: string | null): AppUser | undefined {
    if (!uid) return undefined;
    return this.userMap().get(uid);
  }

  getAssigneeLabel(uid?: string | null): string {
    if (!uid) return '';
    if (uid === this.currentUser()?.uid) return 'You';
    return this.getUser(uid)?.name?.split(' ')[0] || 'Member';
  }

  async addItem() {
    const label = this.newLabel().trim();
    if (!label || this.isAdding()) return;

    this.isAdding.set(true);
    try {
      await this.plannerService.addPackingItem({
        tripId: this.tripId(),
        label,
        category: this.newCategory(),
        quantity: Math.max(1, Math.round(Number(this.newQuantity()) || 1)),
        packed: false,
        assignedTo: this.newAssignee() || null,
        createdBy: this.currentUser().uid,
      });
      this.newLabel.set('');
      this.newQuantity.set(1);
    } finally {
      this.isAdding.set(false);
    }
  }

  togglePacked(item: PackingItem) {
    if (!item.id) return;
    this.plannerService.updatePackingItem(this.tripId(), item.id, {packed: !item.packed});
  }

  deleteItem(item: PackingItem) {
    if (!item.id) return;
    this.plannerService.deletePackingItem(this.tripId(), item.id);
  }

  async addStarterPack(packId: 'essentials' | 'beach' | 'trek') {
    const pack = this.starterPacks.find(p => p.id === packId);
    if (!pack || this.isAdding()) return;

    this.isAdding.set(true);
    try {
      await this.plannerService.addPackingBatch(this.tripId(), this.currentUser().uid, pack.items);
    } finally {
      this.isAdding.set(false);
    }
  }
}
