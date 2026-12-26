import {Component, computed, DestroyRef, inject, Injector, OnDestroy, OnInit, signal} from '@angular/core';
import {DatePipe, DecimalPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {takeUntilDestroyed, toObservable} from '@angular/core/rxjs-interop';
import {filter, switchMap} from 'rxjs';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  LucideAngularModule,
  Pencil,
  Plane,
  Receipt,
  Sparkles,
  Users,
  Wallet,
  X
} from 'lucide-angular';
import {AuthService} from '../../services/auth-service';
import {TripService} from '../../services/trip-service';
import {ProfileSummary, ProfileSummaryService} from '../../services/profile-summary-service';
import {AppUser, AvatarType} from '../../models/app-user';
import {Trip} from '../../models/trip';
import {PRESET_AVATARS, PresetAvatar} from '../../constants/avatars';
import {ThemeSwitcher} from '../theme-switcher/theme-switcher';
import {UpiIdSettings} from '../upi-id-settings/upi-id-settings';

@Component({
  selector: 'app-profile',
  imports: [
    FormsModule,
    DatePipe,
    DecimalPipe,
    LucideAngularModule,
    ThemeSwitcher,
    UpiIdSettings,
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private tripService = inject(TripService);
  private profileSummaryService = inject(ProfileSummaryService);
  private router = inject(Router);
  private injector = inject(Injector);
  private destroyRef = inject(DestroyRef);

  currentUser = signal<AppUser | null>(null);
  trips = signal<Trip[]>([]);
  summary = signal<ProfileSummary>({
    totalTrips: 0,
    tripsCreated: 0,
    totalExpensesCount: 0,
    totalSpend: 0,
    totalToPay: 0,
    totalToGet: 0,
    netBalance: 0,
    toPayPeople: [],
    toGetPeople: [],
  });

  loading = signal(true);
  loadError = signal<string | null>(null);
  activeTab = signal<'pay' | 'get'>('pay');

  // Inline display name editing
  isEditingName = signal(false);
  draftName = signal('');
  isSavingName = signal(false);
  nameError = signal<string | null>(null);
  nameSuccess = signal(false);

  // Avatar picker modal
  showAvatarModal = signal(false);
  selectedAvatarType = signal<AvatarType>('initials');
  selectedAvatarUrl = signal<string | null>(null);
  isSavingAvatar = signal(false);
  avatarError = signal<string | null>(null);

  // Guest -> Google linking
  isLinkingGoogle = signal(false);
  linkError = signal<string | null>(null);
  linkSuccess = signal(false);

  // UPI copy feedback
  copiedUpiId = signal<string | null>(null);

  readonly presetAvatars: PresetAvatar[] = PRESET_AVATARS;

  isGuest = computed(() => !!this.currentUser()?.isGuest);
  googlePhotoUrl = computed(() => this.currentUser()?.googlePhotoURL ?? null);
  displayInitial = computed(() => {
    const name = this.currentUser()?.name?.trim();
    return name ? name.charAt(0).toUpperCase() : '?';
  });

  protected readonly ArrowLeft = ArrowLeft;
  protected readonly ArrowRight = ArrowRight;
  protected readonly ArrowUpRight = ArrowUpRight;
  protected readonly ArrowDownLeft = ArrowDownLeft;
  protected readonly LogOut = LogOut;
  protected readonly Plane = Plane;
  protected readonly Receipt = Receipt;
  protected readonly Users = Users;
  protected readonly Calendar = Calendar;
  protected readonly Wallet = Wallet;
  protected readonly Camera = Camera;
  protected readonly Pencil = Pencil;
  protected readonly Check = Check;
  protected readonly X = X;
  protected readonly AlertCircle = AlertCircle;
  protected readonly AlertTriangle = AlertTriangle;
  protected readonly Copy = Copy;
  protected readonly ChevronDown = ChevronDown;
  protected readonly Sparkles = Sparkles;

  private nameSuccessTimer?: ReturnType<typeof setTimeout>;
  private linkSuccessTimer?: ReturnType<typeof setTimeout>;
  private copyUpiTimer?: ReturnType<typeof setTimeout>;

  ngOnInit() {
    const user$ = toObservable(this.authService._user, { injector: this.injector }).pipe(
      filter((user): user is AppUser => !!user)
    );

    user$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(user => {
      this.currentUser.set(user);
    });

    user$.pipe(
      switchMap(() => this.tripService.getMyTrips()),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: async trips => {
        this.trips.set(trips);
        const uid = this.currentUser()?.uid;
        if (!uid) {
          this.loading.set(false);
          return;
        }
        try {
          this.loadError.set(null);
          const summary = await this.profileSummaryService.loadProfileSummary(uid, trips);
          this.summary.set(summary);
        } catch (err) {
          console.error('Failed to load profile summary:', err);
          this.loadError.set('Could not load expense summary. Please refresh and try again.');
        } finally {
          this.loading.set(false);
        }
      },
      error: err => {
        console.error('Failed to load trips for profile:', err);
        this.loadError.set('Could not load your trips. Please refresh and try again.');
        this.loading.set(false);
      }
    });
  }

  ngOnDestroy() {
    if (this.nameSuccessTimer) clearTimeout(this.nameSuccessTimer);
    if (this.linkSuccessTimer) clearTimeout(this.linkSuccessTimer);
    if (this.copyUpiTimer) clearTimeout(this.copyUpiTimer);
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }

  openTrip(tripId?: string) {
    if (!tripId) return;
    this.router.navigate(['/trip'], { queryParams: { id: tripId } });
  }

  getDate(date: any): Date | null {
    if (!date) return null;
    if (date instanceof Date) return date;
    if (date?.toDate) return date.toDate();
    if (date?.seconds) return new Date(date.seconds * 1000);
    if (typeof date === 'string') return new Date(date);
    return null;
  }

  // ── Display name editing ─────────────────────────────────────────────────
  startEditName() {
    this.draftName.set(this.currentUser()?.name ?? '');
    this.nameError.set(null);
    this.nameSuccess.set(false);
    this.isEditingName.set(true);
  }

  cancelEditName() {
    this.isEditingName.set(false);
    this.nameError.set(null);
  }

  async saveName() {
    const user = this.currentUser();
    if (!user || this.isSavingName()) return;

    const trimmed = this.draftName().trim();
    if (trimmed.length < 2) {
      this.nameError.set('Please enter a name with at least 2 characters.');
      return;
    }
    if (trimmed.length > 40) {
      this.nameError.set('Name must be 40 characters or fewer.');
      return;
    }

    this.isSavingName.set(true);
    this.nameError.set(null);
    try {
      await this.authService.updateUserProfile(user.uid, { name: trimmed });
      this.currentUser.update(u => (u ? { ...u, name: trimmed } : u));
      this.isEditingName.set(false);
      this.nameSuccess.set(true);
      if (this.nameSuccessTimer) clearTimeout(this.nameSuccessTimer);
      this.nameSuccessTimer = setTimeout(() => this.nameSuccess.set(false), 3000);
    } catch (err: any) {
      this.nameError.set(err?.message || 'Failed to update name. Please try again.');
    } finally {
      this.isSavingName.set(false);
    }
  }

  // ── Avatar picker ────────────────────────────────────────────────────────
  openAvatarPicker() {
    const user = this.currentUser();
    if (!user) return;

    const inferredType: AvatarType =
      user.avatarType ?? (user.photoURL ? (user.photoURL.startsWith('/avatars/') ? 'preset' : 'google') : 'initials');

    this.selectedAvatarType.set(inferredType);
    this.selectedAvatarUrl.set(user.photoURL ?? null);
    this.avatarError.set(null);
    this.showAvatarModal.set(true);
  }

  closeAvatarPicker() {
    this.showAvatarModal.set(false);
    this.avatarError.set(null);
  }

  selectGoogleAvatar() {
    const googleUrl = this.googlePhotoUrl();
    if (!googleUrl) return;
    this.selectedAvatarType.set('google');
    this.selectedAvatarUrl.set(googleUrl);
  }

  selectInitialsAvatar() {
    this.selectedAvatarType.set('initials');
    this.selectedAvatarUrl.set(null);
  }

  selectPresetAvatar(avatar: PresetAvatar) {
    this.selectedAvatarType.set('preset');
    this.selectedAvatarUrl.set(avatar.url);
  }

  async saveAvatar() {
    const user = this.currentUser();
    if (!user || this.isSavingAvatar()) return;

    this.isSavingAvatar.set(true);
    this.avatarError.set(null);

    const avatarType = this.selectedAvatarType();
    const photoURL = this.selectedAvatarUrl();

    try {
      await this.authService.updateUserProfile(user.uid, {
        avatarType,
        photoURL,
      });
      this.currentUser.update(u => (u ? { ...u, avatarType, photoURL } : u));
      this.showAvatarModal.set(false);
    } catch (err: any) {
      this.avatarError.set(err?.message || 'Failed to save avatar. Please try again.');
    } finally {
      this.isSavingAvatar.set(false);
    }
  }

  // ── UPI callbacks ────────────────────────────────────────────────────────
  onUpiSaved(upiId: string) {
    this.currentUser.update(u => (u ? { ...u, upiId } : u));
  }

  onUpiRemoved() {
    this.currentUser.update(u => (u ? { ...u, upiId: undefined } : u));
  }

  copyUpi(upiId: string) {
    navigator.clipboard.writeText(upiId).then(() => {
      this.copiedUpiId.set(upiId);
      if (this.copyUpiTimer) clearTimeout(this.copyUpiTimer);
      this.copyUpiTimer = setTimeout(() => this.copiedUpiId.set(null), 2000);
    });
  }

  // ── Guest account linking & logout ───────────────────────────────────────
  async linkWithGoogle() {
    if (this.isLinkingGoogle()) return;
    this.linkError.set(null);
    this.linkSuccess.set(false);
    this.isLinkingGoogle.set(true);

    try {
      const updated = await this.authService.linkGuestWithGoogle();
      this.currentUser.set(updated);
      this.linkSuccess.set(true);

      const modal = document.getElementById('profile_logout_modal') as HTMLDialogElement;
      modal?.close();

      if (this.linkSuccessTimer) clearTimeout(this.linkSuccessTimer);
      this.linkSuccessTimer = setTimeout(() => this.linkSuccess.set(false), 4000);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        this.linkError.set(err?.message || 'Failed to link Google account. Please try again.');
      }
    } finally {
      this.isLinkingGoogle.set(false);
    }
  }

  logout() {
    this.authService.logout();
    const modal = document.getElementById('profile_logout_modal') as HTMLDialogElement;
    modal?.close();
  }
}
