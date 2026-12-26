import {inject, Injectable, signal} from '@angular/core';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {AuthService} from './auth-service';
import {Trip} from '../models/trip';
import {Firestore} from '@angular/fire/firestore';
import {Observable, of, switchMap} from 'rxjs';
import {Auth, authState} from '@angular/fire/auth';
import {AppUser} from '../models/app-user';

@Injectable({
  providedIn: 'root',
})
export class TripService {
  searchQuery = signal<string>('');
  private fireStore = inject(Firestore);
  private firebaseAuth = inject(Auth);
  private auth = inject(AuthService);
  private tripCollection = collection(this.fireStore, 'trips');
  private ensuredInvites = new Set<string>();

  async createTrip(name: string, tripDate: Date) {
    const user = this.auth._user();
    if (!user) return;

    const shareCode = this.generateShareCode();
    const tripRef = doc(this.tripCollection);
    const inviteRef = doc(this.fireStore, `tripInvites/${shareCode}`);
    const now = new Date();

    const batch = writeBatch(this.fireStore);
    batch.set(tripRef, {
      name,
      createdBy: user.uid,
      tripDate,
      shareCode,
      members: [user.uid],
      createdAt: now,
    });
    batch.set(inviteRef, {
      tripId: tripRef.id,
      tripName: name,
      createdBy: user.uid,
      createdAt: now,
    });

    await batch.commit();
    this.ensuredInvites.add(shareCode);
    return tripRef;
  }

  getTripById(tripId: string): Observable<Trip | null> {
    return new Observable(observer => {
      const tripRef = doc(this.fireStore, `trips/${tripId}`);
      const unsub = onSnapshot(tripRef, snapshot => {
        if (!snapshot.exists()) {
          observer.next(null);
          return;
        }
        observer.next({id: snapshot.id, ...snapshot.data()} as Trip);
      }, error => observer.error(error));

      return () => unsub();
    });
  }

  getMyTrips(): Observable<Trip[]> {
    return authState(this.firebaseAuth).pipe(
      switchMap(user => {
        if (!user) return of([]);

        return new Observable<Trip[]>(observer => {
          const q = query(this.tripCollection, where('members', 'array-contains', user.uid));
          const unsub = onSnapshot(q, snapshot => {
            const trips = snapshot.docs.map(d => ({id: d.id, ...d.data()} as Trip));
            observer.next(trips);
          }, error => observer.error(error));

          return () => unsub();
        });
      })
    );
  }

  updateTrip(id: string, name: string) {
    const tripDoc = doc(this.fireStore, `trips/${id}`);
    return updateDoc(tripDoc, {name});
  }

  updateTripBudget(id: string, budget: number | null) {
    const tripDoc = doc(this.fireStore, `trips/${id}`);
    return updateDoc(tripDoc, {budget: budget && budget > 0 ? budget : null});
  }

  /**
   * Resolves a trip via the exact-key lookup doc `/tripInvites/{shareCode}` so
   * member-scoped Firestore rules never have to expose trip list queries.
   */
  async joinTripByCode(code: string) {
    const user = this.auth._user();
    if (!user) return;

    const normalized = code.trim().toUpperCase();
    if (!normalized) throw new Error('Please enter a valid share code');

    const inviteRef = doc(this.fireStore, `tripInvites/${normalized}`);
    const inviteSnap = await getDoc(inviteRef);

    if (!inviteSnap.exists()) {
      throw new Error('Invalid share code');
    }

    const inviteData = inviteSnap.data() as {tripId: string};
    if (!inviteData?.tripId) {
      throw new Error('Invalid share code');
    }

    const tripRef = doc(this.fireStore, `trips/${inviteData.tripId}`);

    // If the user is already a member, reading the trip succeeds and we exit early.
    try {
      const existing = await getDoc(tripRef);
      if (existing.exists()) return;
    } catch {
      // Expected PERMISSION_DENIED for non-members under member-scoped rules.
    }

    await updateDoc(tripRef, {members: arrayUnion(user.uid)});
  }

  /**
   * Lazily backfills `/tripInvites/{shareCode}` for pre-existing trips owned by
   * the signed-in user so old share codes keep working after tightening rules.
   */
  async ensureInviteDoc(trip: Trip): Promise<void> {
    const user = this.auth._user();
    if (!user || !trip?.id || !trip.shareCode || trip.isDemo) return;
    if (trip.createdBy !== user.uid) return;
    if (this.ensuredInvites.has(trip.shareCode)) return;

    try {
      const inviteRef = doc(this.fireStore, `tripInvites/${trip.shareCode}`);
      const snap = await getDoc(inviteRef);
      if (!snap.exists()) {
        await setDoc(inviteRef, {
          tripId: trip.id,
          tripName: trip.name,
          createdBy: user.uid,
          createdAt: new Date(),
        });
      }
      this.ensuredInvites.add(trip.shareCode);
    } catch (error) {
      console.warn('Could not verify trip invite doc:', error);
    }
  }

  async deleteTrip(id: string) {
    const tripDoc = doc(this.fireStore, `trips/${id}`);
    let tripData: Trip | null = null;

    try {
      const snap = await getDoc(tripDoc);
      if (snap.exists()) {
        tripData = {id: snap.id, ...snap.data()} as Trip;
      }
    } catch {
      // Fall back to direct delete attempt below
    }

    // Remove subcollections so no orphan documents remain
    const subcollections = ['expenses', 'notes', 'packingItems', 'itinerary'];
    for (const sub of subcollections) {
      try {
        const snap = await getDocs(collection(this.fireStore, `trips/${id}/${sub}`));
        if (!snap.empty) {
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const batch = writeBatch(this.fireStore);
            for (const d of docs.slice(i, i + 400)) {
              batch.delete(d.ref);
            }
            await batch.commit();
          }
        }
      } catch (error) {
        console.warn(`Could not clean up trip ${sub} before deleting trip:`, error);
      }
    }

    // Remove invite lookup doc for non-demo trips
    if (tripData && !tripData.isDemo && tripData.shareCode) {
      try {
        await deleteDoc(doc(this.fireStore, `tripInvites/${tripData.shareCode}`));
        this.ensuredInvites.delete(tripData.shareCode);
      } catch (error) {
        console.warn('Could not remove trip invite doc:', error);
      }
    }

    return deleteDoc(tripDoc);
  }

  getMembersByTripId(tripId: string): Observable<AppUser[]> {
    return new Observable(observer => {
      const tripRef = doc(this.fireStore, `trips/${tripId}`);

      const unsubTrip = onSnapshot(tripRef, async (tripSnap) => {
        if (!tripSnap.exists()) {
          observer.next([]);
          return;
        }

        const trip = tripSnap.data() as Trip & {memberIds?: string[]};
        const memberIds: string[] = trip.memberIds || trip.members || [];
        const demoMembers: AppUser[] = trip.demoMembers ?? [];

        if (!memberIds.length) {
          observer.next(demoMembers);
          return;
        }

        const usersRef = collection(this.fireStore, 'users');
        const chunkSize = 10;
        const results: AppUser[] = [];

        for (let i = 0; i < memberIds.length; i += chunkSize) {
          const chunk = memberIds.slice(i, i + chunkSize);
          const q = query(usersRef, where('__name__', 'in', chunk));
          const snapshot = await getDocs(q);
          results.push(
            ...snapshot.docs.map(d => ({uid: d.id, ...d.data()} as AppUser))
          );
        }

        const merged = new Map<string, AppUser>();
        for (const u of [...results, ...demoMembers]) {
          merged.set(u.uid, u);
        }

        observer.next(Array.from(merged.values()));
      }, error => observer.error(error));

      return () => unsubTrip();
    });
  }

  private generateShareCode(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }
}
