import {Component, computed, DestroyRef, effect, inject, input, output, signal} from '@angular/core';
import {DatePipe, DecimalPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subscription} from 'rxjs';
import {
  CalendarDays,
  Clock,
  ExternalLink,
  LucideAngularModule,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Trash,
  X,
} from 'lucide-angular';
import {ItineraryItem} from '../../../models/trip-planner';
import {Trip} from '../../../models/trip';
import {AppUser} from '../../../models/app-user';
import {TripPlannerService} from '../../../services/trip-planner-service';

@Component({
  selector: 'app-trip-itinerary',
  imports: [DatePipe, DecimalPipe, FormsModule, LucideAngularModule],
  templateUrl: './trip-itinerary.html',
})
export class TripItinerary {
  trip = input.required<Trip>();
  currentUser = input.required<AppUser>();
  logExpense = output<ItineraryItem>();

  private plannerService = inject(TripPlannerService);
  private destroyRef = inject(DestroyRef);
  private sub?: Subscription;

  items = signal<ItineraryItem[]>([]);
  loading = signal(true);
  showModal = signal(false);
  editingId = signal<string | null>(null);
  isSaving = signal(false);

  draftDay = signal(1);
  draftTime = signal('');
  draftTitle = signal('');
  draftLocation = signal('');
  draftNotes = signal('');
  draftEstimatedCost = signal<string>('');
  formError = signal<string | null>(null);

  protected readonly CalendarDays = CalendarDays;
  protected readonly Clock = Clock;
  protected readonly MapPin = MapPin;
  protected readonly ExternalLink = ExternalLink;
  protected readonly Plus = Plus;
  protected readonly Pencil = Pencil;
  protected readonly Trash = Trash;
  protected readonly Receipt = Receipt;
  protected readonly X = X;

  dayGroups = computed(() => {
    const groups = new Map<number, ItineraryItem[]>();
    for (const item of this.items()) {
      const list = groups.get(item.day) ?? [];
      list.push(item);
      groups.set(item.day, list);
    }

    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([day, list]) => ({
        day,
        date: this.getDayDate(day),
        items: list,
        estimatedTotal: list.reduce((sum, i) => sum + (Number(i.estimatedCost) || 0), 0),
      }));
  });

  totalEstimated = computed(() =>
    this.items().reduce((sum, i) => sum + (Number(i.estimatedCost) || 0), 0)
  );

  constructor() {
    effect(() => {
      const tripId = this.trip()?.id;
      if (!tripId) return;
      this.sub?.unsubscribe();
      this.loading.set(true);
      this.sub = this.plannerService.getItinerary(tripId)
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

  getDayDate(day: number): Date | null {
    const base = this.trip()?.tripDate as any;
    if (!base) return null;
    let d: Date;
    if (base instanceof Date) d = new Date(base);
    else if (typeof base?.toDate === 'function') d = base.toDate();
    else if (typeof base?.seconds === 'number') d = new Date(base.seconds * 1000);
    else d = new Date(base);
    if (isNaN(d.getTime())) return null;
    d.setDate(d.getDate() + (day - 1));
    return d;
  }

  mapsUrl(location: string): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
  }

  openAddModal(day = 1) {
    this.editingId.set(null);
    this.draftDay.set(day);
    this.draftTime.set('');
    this.draftTitle.set('');
    this.draftLocation.set('');
    this.draftNotes.set('');
    this.draftEstimatedCost.set('');
    this.formError.set(null);
    this.showModal.set(true);
  }

  openEditModal(item: ItineraryItem) {
    this.editingId.set(item.id ?? null);
    this.draftDay.set(item.day || 1);
    this.draftTime.set(item.time ?? '');
    this.draftTitle.set(item.title);
    this.draftLocation.set(item.location ?? '');
    this.draftNotes.set(item.notes ?? '');
    this.draftEstimatedCost.set(item.estimatedCost ? String(item.estimatedCost) : '');
    this.formError.set(null);
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.editingId.set(null);
    this.formError.set(null);
  }

  async saveStop() {
    const tripId = this.trip()?.id;
    const title = this.draftTitle().trim();
    const day = Math.max(1, Math.round(Number(this.draftDay()) || 1));

    if (!tripId || this.isSaving()) return;
    if (title.length < 2) {
      this.formError.set('Enter a title for this stop.');
      return;
    }

    const est = this.draftEstimatedCost().trim()
      ? Math.max(0, Number(this.draftEstimatedCost()) || 0)
      : null;

    const payload = {
      tripId,
      day,
      time: this.draftTime().trim() || '',
      title,
      location: this.draftLocation().trim() || '',
      notes: this.draftNotes().trim() || '',
      estimatedCost: est && est > 0 ? est : null,
    };

    this.isSaving.set(true);
    try {
      const editId = this.editingId();
      if (editId) {
        await this.plannerService.updateItineraryItem(tripId, editId, payload);
      } else {
        await this.plannerService.addItineraryItem({
          ...payload,
          createdBy: this.currentUser().uid,
        });
      }
      this.closeModal();
    } catch {
      this.formError.set('Could not save stop. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  deleteStop(item: ItineraryItem) {
    const tripId = this.trip()?.id;
    if (!tripId || !item.id) return;
    this.plannerService.deleteItineraryItem(tripId, item.id);
  }
}
