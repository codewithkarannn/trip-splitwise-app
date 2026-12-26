import {inject, Injectable} from '@angular/core';
import {Firestore} from '@angular/fire/firestore';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {Observable} from 'rxjs';
import {ItineraryItem, PackingCategory, PackingItem, TripNote} from '../models/trip-planner';

@Injectable({
  providedIn: 'root',
})
export class TripPlannerService {
  private fireStore = inject(Firestore);

  // ── Notes ────────────────────────────────────────────────────────────────
  getNotes(tripId: string): Observable<TripNote[]> {
    return new Observable(observer => {
      const ref = collection(this.fireStore, `trips/${tripId}/notes`);
      const unsub = onSnapshot(
        ref,
        snap => {
          const items = snap.docs.map(d => ({id: d.id, ...d.data()} as TripNote));
          items.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
          });
          observer.next(items);
        },
        err => observer.error(err)
      );
      return () => unsub();
    });
  }

  addNote(note: Omit<TripNote, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date().toISOString();
    return addDoc(collection(this.fireStore, `trips/${note.tripId}/notes`), {
      ...note,
      createdAt: now,
      updatedAt: now,
    });
  }

  updateNote(tripId: string, noteId: string, updates: Partial<TripNote>) {
    return updateDoc(doc(this.fireStore, `trips/${tripId}/notes/${noteId}`), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  }

  deleteNote(tripId: string, noteId: string) {
    return deleteDoc(doc(this.fireStore, `trips/${tripId}/notes/${noteId}`));
  }

  // ── Packing Checklist ────────────────────────────────────────────────────
  getPackingItems(tripId: string): Observable<PackingItem[]> {
    return new Observable(observer => {
      const ref = collection(this.fireStore, `trips/${tripId}/packingItems`);
      const unsub = onSnapshot(
        ref,
        snap => {
          const items = snap.docs.map(d => ({id: d.id, ...d.data()} as PackingItem));
          items.sort((a, b) => {
            if (a.packed !== b.packed) return a.packed ? 1 : -1;
            return (a.createdAt || '').localeCompare(b.createdAt || '');
          });
          observer.next(items);
        },
        err => observer.error(err)
      );
      return () => unsub();
    });
  }

  addPackingItem(item: Omit<PackingItem, 'id' | 'createdAt'>) {
    return addDoc(collection(this.fireStore, `trips/${item.tripId}/packingItems`), {
      ...item,
      createdAt: new Date().toISOString(),
    });
  }

  async addPackingBatch(
    tripId: string,
    createdBy: string,
    items: {label: string; category: PackingCategory; quantity?: number}[]
  ) {
    const ref = collection(this.fireStore, `trips/${tripId}/packingItems`);
    const batch = writeBatch(this.fireStore);
    const now = new Date().toISOString();

    for (const item of items) {
      batch.set(doc(ref), {
        tripId,
        label: item.label,
        category: item.category,
        quantity: item.quantity ?? 1,
        packed: false,
        assignedTo: null,
        createdBy,
        createdAt: now,
      });
    }

    await batch.commit();
  }

  updatePackingItem(tripId: string, itemId: string, updates: Partial<PackingItem>) {
    return updateDoc(doc(this.fireStore, `trips/${tripId}/packingItems/${itemId}`), updates);
  }

  deletePackingItem(tripId: string, itemId: string) {
    return deleteDoc(doc(this.fireStore, `trips/${tripId}/packingItems/${itemId}`));
  }

  // ── Itinerary ────────────────────────────────────────────────────────────
  getItinerary(tripId: string): Observable<ItineraryItem[]> {
    return new Observable(observer => {
      const ref = collection(this.fireStore, `trips/${tripId}/itinerary`);
      const unsub = onSnapshot(
        ref,
        snap => {
          const items = snap.docs.map(d => ({id: d.id, ...d.data()} as ItineraryItem));
          items.sort((a, b) => {
            if (a.day !== b.day) return a.day - b.day;
            const timeA = a.time || '99:99';
            const timeB = b.time || '99:99';
            if (timeA !== timeB) return timeA.localeCompare(timeB);
            return (a.createdAt || '').localeCompare(b.createdAt || '');
          });
          observer.next(items);
        },
        err => observer.error(err)
      );
      return () => unsub();
    });
  }

  addItineraryItem(item: Omit<ItineraryItem, 'id' | 'createdAt'>) {
    return addDoc(collection(this.fireStore, `trips/${item.tripId}/itinerary`), {
      ...item,
      createdAt: new Date().toISOString(),
    });
  }

  updateItineraryItem(tripId: string, itemId: string, updates: Partial<ItineraryItem>) {
    return updateDoc(doc(this.fireStore, `trips/${tripId}/itinerary/${itemId}`), updates);
  }

  deleteItineraryItem(tripId: string, itemId: string) {
    return deleteDoc(doc(this.fireStore, `trips/${tripId}/itinerary/${itemId}`));
  }
}
