import {Component, computed, DestroyRef, effect, inject, input, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subscription} from 'rxjs';
import {
  LucideAngularModule,
  Pencil,
  Pin,
  Plus,
  StickyNote,
  Trash,
  X,
} from 'lucide-angular';
import {NoteColor, TripNote} from '../../../models/trip-planner';
import {AppUser} from '../../../models/app-user';
import {TripPlannerService} from '../../../services/trip-planner-service';

@Component({
  selector: 'app-trip-notes',
  imports: [DatePipe, FormsModule, LucideAngularModule],
  templateUrl: './trip-notes.html',
})
export class TripNotes {
  tripId = input.required<string>();
  users = input.required<AppUser[]>();
  currentUser = input.required<AppUser>();

  private plannerService = inject(TripPlannerService);
  private destroyRef = inject(DestroyRef);
  private sub?: Subscription;

  notes = signal<TripNote[]>([]);
  loading = signal(true);
  showModal = signal(false);
  editingId = signal<string | null>(null);
  isSaving = signal(false);

  draftTitle = signal('');
  draftContent = signal('');
  draftColor = signal<NoteColor>('default');
  draftPinned = signal(false);
  formError = signal<string | null>(null);

  readonly colors: {id: NoteColor; label: string; dotClass: string}[] = [
    {id: 'default', label: 'Default', dotClass: 'bg-base-300'},
    {id: 'info', label: 'Blue', dotClass: 'bg-info'},
    {id: 'warning', label: 'Amber', dotClass: 'bg-warning'},
    {id: 'success', label: 'Green', dotClass: 'bg-success'},
  ];

  protected readonly StickyNote = StickyNote;
  protected readonly Plus = Plus;
  protected readonly Pin = Pin;
  protected readonly Pencil = Pencil;
  protected readonly Trash = Trash;
  protected readonly X = X;

  private userMap = computed(() => new Map(this.users().map(u => [u.uid, u])));

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (!id) return;
      this.sub?.unsubscribe();
      this.loading.set(true);
      this.sub = this.plannerService.getNotes(id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: data => {
            this.notes.set(data);
            this.loading.set(false);
          },
          error: () => this.loading.set(false),
        });
    });
  }

  getAuthorName(uid: string): string {
    if (uid === this.currentUser()?.uid) return 'You';
    return this.userMap().get(uid)?.name || 'Member';
  }

  cardBorderClass(color: NoteColor): string {
    switch (color) {
      case 'info':
        return 'border-info/40 bg-info/5';
      case 'warning':
        return 'border-warning/40 bg-warning/5';
      case 'success':
        return 'border-success/40 bg-success/5';
      default:
        return 'border-base-200 bg-base-100';
    }
  }

  openAddModal() {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftContent.set('');
    this.draftColor.set('default');
    this.draftPinned.set(false);
    this.formError.set(null);
    this.showModal.set(true);
  }

  openEditModal(note: TripNote) {
    this.editingId.set(note.id ?? null);
    this.draftTitle.set(note.title);
    this.draftContent.set(note.content);
    this.draftColor.set(note.color || 'default');
    this.draftPinned.set(!!note.pinned);
    this.formError.set(null);
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.editingId.set(null);
    this.formError.set(null);
  }

  async saveNote() {
    const title = this.draftTitle().trim();
    const content = this.draftContent().trim();
    if (!title && !content) {
      this.formError.set('Add a title or note text.');
      return;
    }

    this.isSaving.set(true);
    try {
      const editId = this.editingId();
      if (editId) {
        await this.plannerService.updateNote(this.tripId(), editId, {
          title: title || 'Note',
          content,
          color: this.draftColor(),
          pinned: this.draftPinned(),
        });
      } else {
        await this.plannerService.addNote({
          tripId: this.tripId(),
          title: title || 'Note',
          content,
          color: this.draftColor(),
          pinned: this.draftPinned(),
          createdBy: this.currentUser().uid,
        });
      }
      this.closeModal();
    } catch {
      this.formError.set('Could not save note. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  togglePin(note: TripNote) {
    if (!note.id) return;
    this.plannerService.updateNote(this.tripId(), note.id, {pinned: !note.pinned});
  }

  deleteNote(note: TripNote) {
    if (!note.id) return;
    this.plannerService.deleteNote(this.tripId(), note.id);
  }
}
