import {DestroyRef, inject, Injectable} from '@angular/core';
import {Auth, authState} from '@angular/fire/auth';
import {
  GoogleAuthProvider,
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
  updateProfile,
  User
} from 'firebase/auth';
import {collection, doc, getDoc, getDocs, onSnapshot, query, setDoc, where} from 'firebase/firestore';
import {combineLatest, map, Observable, of, switchMap} from 'rxjs';
import {AppUser, AvatarType} from '../models/app-user';
import {Router} from '@angular/router';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {docData, Firestore} from '@angular/fire/firestore';

@Injectable({ providedIn: 'root' })
export class AuthService {


  private auth = inject(Auth);
  private router = inject(Router);
  private fireStore = inject(Firestore);
  private destroyRef = inject(DestroyRef);
  private authState$ = authState(this.auth);
  private isAuthenticating = false;
  // undefined = loading, null = logged out, AppUser = logged in
  _user = toSignal<AppUser | null | undefined>(
    this.authState$.pipe(
      switchMap(firebaseUser => {
        if (!firebaseUser) return of(null);

        // Live listener on the user's Firestore doc
        const userRef = doc(this.fireStore, `users/${firebaseUser.uid}`);
        return docData(userRef, { idField: 'uid' }) as Observable<AppUser>;
      })
    ),
    { initialValue: undefined }
  );


  constructor() {
    this.authState$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(firebaseUser => {
      if (this.isAuthenticating) return;

      if (firebaseUser) {
        if (this.router.url === '/login') {
          this.router.navigate(['/dashboard']);
        }
      } else {
        try {
          const url = typeof window !== 'undefined' ? window.location.search : '';
          const params = new URLSearchParams(url);
          const code = params.get('join')?.trim().toUpperCase();
          if (code) {
            sessionStorage.setItem('pendingJoinCode', code);
          }
        } catch {
          // Ignore storage access errors
        }
        this.router.navigate(['/login']);
      }
    });
  }

  async loginWithGoogle(): Promise<void> {
    this.isAuthenticating = true;
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(this.auth, provider);
      if (result.user) {
        await this.saveUser(result.user, { isGuest: false });
        await this.router.navigate(['/dashboard']);
      }
    } catch (error) {
      console.error('Google login failed:', error);
      throw error;
    } finally {
      this.isAuthenticating = false;
    }
  }

  async loginAsGuest(displayName: string): Promise<void> {
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      throw new Error('Please enter a name with at least 2 characters.');
    }

    this.isAuthenticating = true;
    try {
      const result = await signInAnonymously(this.auth);
      await updateProfile(result.user, { displayName: trimmed });
      await this.saveUser(result.user, { name: trimmed, isGuest: true });
      await this.router.navigate(['/dashboard']);
    } catch (error: any) {
      console.error('Guest login failed:', error);
      if (
        error?.code === 'auth/operation-not-allowed' ||
        error?.code === 'auth/admin-restricted-operation'
      ) {
        throw new Error('Guest login is not enabled in Firebase Authentication yet.');
      }
      throw error;
    } finally {
      this.isAuthenticating = false;
    }
  }

  async linkGuestWithGoogle(): Promise<AppUser> {
    const current = this.auth.currentUser;
    if (!current || !current.isAnonymous) {
      throw new Error('No guest session found to link.');
    }

    this.isAuthenticating = true;
    try {
      const provider = new GoogleAuthProvider();
      const result = await linkWithPopup(current, provider);
      return await this.saveUser(result.user, { isGuest: false });
    } catch (error: any) {
      console.error('Linking guest account with Google failed:', error);
      if (error?.code === 'auth/credential-already-in-use') {
        throw new Error(
          'This Google account is already linked to another user. Sign out to log into it directly.'
        );
      }
      throw error;
    } finally {
      this.isAuthenticating = false;
    }
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
    this.router.navigate(['/login']);
  }

  async updateUserProfile(
    uid: string,
    updates: {
      name?: string;
      photoURL?: string | null;
      avatarType?: AvatarType;
    }
  ): Promise<void> {
    const payload: Record<string, any> = { updatedAt: new Date() };

    if (updates.name !== undefined) {
      const trimmed = updates.name.trim();
      if (trimmed.length < 2) {
        throw new Error('Please enter a name with at least 2 characters.');
      }
      if (trimmed.length > 40) {
        throw new Error('Name must be 40 characters or fewer.');
      }
      payload['name'] = trimmed;

      if (this.auth.currentUser && this.auth.currentUser.uid === uid) {
        await updateProfile(this.auth.currentUser, { displayName: trimmed });
      }
    }

    if (updates.photoURL !== undefined) {
      payload['photoURL'] = updates.photoURL;
    }
    if (updates.avatarType !== undefined) {
      payload['avatarType'] = updates.avatarType;
    }

    const userRef = doc(this.fireStore, `users/${uid}`);
    await setDoc(userRef, payload, { merge: true });
  }

  async getUsersByIdsOnce(ids: string[]): Promise<AppUser[]> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (!uniqueIds.length) return [];

    const usersRef = collection(this.fireStore, 'users');
    const chunkSize = 10;
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      chunks.push(uniqueIds.slice(i, i + chunkSize));
    }

    const results: AppUser[] = [];
    for (const chunk of chunks) {
      const q = query(usersRef, where('__name__', 'in', chunk));
      const snapshot = await getDocs(q);
      results.push(
        ...snapshot.docs.map(d => ({ uid: d.id, ...d.data() } as AppUser))
      );
    }

    return results;
  }

  getUsersByIds(ids: string[]): Observable<AppUser[]> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (!uniqueIds.length) return of([]);

    const chunkSize = 10;
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      chunks.push(uniqueIds.slice(i, i + chunkSize));
    }

    const chunkStreams = chunks.map(chunk =>
      new Observable<AppUser[]>(observer => {
        const usersRef = collection(this.fireStore, 'users');
        const q = query(usersRef, where('__name__', 'in', chunk));
        const unsub = onSnapshot(
          q,
          snapshot => {
            const users = snapshot.docs.map(d => ({ uid: d.id, ...d.data() } as AppUser));
            observer.next(users);
          },
          error => observer.error(error)
        );
        return () => unsub();
      })
    );

    return combineLatest(chunkStreams).pipe(
      map(groups => groups.flat())
    );
  }

  private async saveUser(
    user: User,
    overrides?: { name?: string | null; isGuest?: boolean }
  ): Promise<AppUser> {
    const userRef = doc(this.fireStore, `users/${user.uid}`);
    const existing = await getDoc(userRef);
    const existingData = existing.exists() ? existing.data() : {};

    const googlePhotoURL = user.photoURL ?? existingData['googlePhotoURL'] ?? null;
    const existingAvatarType = existingData['avatarType'] as AvatarType | undefined;
    const keepCustomAvatar =
      existingAvatarType === 'preset' || existingAvatarType === 'initials';

    const avatarType: AvatarType = keepCustomAvatar
      ? existingAvatarType!
      : googlePhotoURL
        ? 'google'
        : 'initials';

    const photoURL: string | null = keepCustomAvatar
      ? (existingData['photoURL'] ?? null)
      : googlePhotoURL;

    const payload = {
      name: overrides?.name ?? existingData['name'] ?? user.displayName ?? 'Guest',
      email: user.email ?? null,
      photoURL,
      googlePhotoURL,
      avatarType,
      isGuest: overrides?.isGuest ?? user.isAnonymous,
      ...(existing.exists() ? {} : { upiId: null, createdAt: new Date() }),
      updatedAt: new Date()
    };

    await setDoc(userRef, payload, { merge: true });

    return {
      uid: user.uid,
      ...existingData,
      ...payload
    } as AppUser;
  }
}
