import {Component, computed, inject, input, signal} from '@angular/core';
import {DecimalPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {
  AlertTriangle,
  CheckCircle2,
  LucideAngularModule,
  Pencil,
  Target,
  Trash,
  X,
} from 'lucide-angular';
import {Trip} from '../../models/trip';
import {Expense} from '../../models/expense';
import {calculateBudgetStatus} from '../../utils/budget-calculator';
import {TripService} from '../../services/trip-service';

@Component({
  selector: 'app-trip-budget-meter',
  imports: [DecimalPipe, FormsModule, LucideAngularModule],
  templateUrl: './trip-budget-meter.html',
})
export class TripBudgetMeter {
  trip = input.required<Trip>();
  expenses = input.required<Expense[]>();
  memberCount = input.required<number>();

  private tripService = inject(TripService);

  showModal = signal(false);
  draftBudget = signal<string>('');
  isSaving = signal(false);
  error = signal<string | null>(null);

  readonly presets = [10000, 20000, 35000, 50000];

  protected readonly Target = Target;
  protected readonly Pencil = Pencil;
  protected readonly Trash = Trash;
  protected readonly X = X;
  protected readonly AlertTriangle = AlertTriangle;
  protected readonly CheckCircle2 = CheckCircle2;

  status = computed(() =>
    calculateBudgetStatus(this.trip()?.budget, this.expenses(), this.memberCount())
  );

  openModal() {
    const current = this.trip()?.budget;
    this.draftBudget.set(current && current > 0 ? String(current) : '');
    this.error.set(null);
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.error.set(null);
  }

  applyPreset(amount: number) {
    this.draftBudget.set(String(amount));
    this.error.set(null);
  }

  async saveBudget() {
    const tripId = this.trip()?.id;
    if (!tripId || this.isSaving()) return;

    const raw = Number(this.draftBudget());
    if (!raw || raw <= 0 || isNaN(raw)) {
      this.error.set('Enter a valid budget greater than ₹0.');
      return;
    }

    this.isSaving.set(true);
    this.error.set(null);
    try {
      await this.tripService.updateTripBudget(tripId, Math.round(raw));
      this.closeModal();
    } catch {
      this.error.set('Could not save budget. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  async clearBudget() {
    const tripId = this.trip()?.id;
    if (!tripId || this.isSaving()) return;

    this.isSaving.set(true);
    try {
      await this.tripService.updateTripBudget(tripId, null);
      this.closeModal();
    } catch {
      this.error.set('Could not remove budget. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }
}
