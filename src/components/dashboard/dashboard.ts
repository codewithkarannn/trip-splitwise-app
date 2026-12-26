import {Component, DestroyRef, inject, Injector, OnDestroy, OnInit, signal, ViewChild} from '@angular/core';
import {AuthService} from '../../services/auth-service';
import {TripService} from '../../services/trip-service';
import {FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators} from '@angular/forms';
import {Trip} from '../../models/trip';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Hash,
  Link,
  LogOut,
  LucideAngularModule,
  Plane,
  Plus,
  Trash,
  Users,
  Wallet,
  X
} from 'lucide-angular';
import {DatePipe} from '@angular/common';
import {Router} from '@angular/router';
import {takeUntilDestroyed, toObservable} from '@angular/core/rxjs-interop';
import {filter, switchMap, take} from 'rxjs';
import {ThemeSwitcher} from '../theme-switcher/theme-switcher';
import {AppUser} from '../../models/app-user';
import {UserList} from '../shared/user-list/user-list';
import {UpiIdSettings} from '../upi-id-settings/upi-id-settings';

@Component({
  selector: 'app-dashboard',
  imports: [
    FormsModule,
    LucideAngularModule,
    DatePipe,
    ThemeSwitcher,
    ReactiveFormsModule,
    UserList,
    UpiIdSettings
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit, OnDestroy {

  tripService  = inject(TripService);
  authService  = inject(AuthService);
  router       = inject(Router);
  private destroyRef = inject(DestroyRef);

  selectedTripId       = signal<string | null>(null);
  tripName             = '';
  joinCode: string | null = null;
  tripDate: string     = new Date().toISOString().split('T')[0];
  loading              = signal(true);
  myTrips              = signal<Trip[]>([]);
  shareCodeCopied      = signal<string | null>(null);
  currentUser          = signal<AppUser>({} as AppUser);
  userListSelectedTripId = signal<string>('');
  showUpiModal         = signal(false);
  showUpiNudge         = signal(false);
  isLinkingGoogle      = signal(false);
  linkError            = signal<string | null>(null);
  linkSuccess          = signal(false);

  @ViewChild('membersModal') membersModal!: UserList;

  protected readonly Plane         = Plane;
  protected readonly Plus          = Plus;
  protected readonly Link          = Link;
  protected readonly LogOut        = LogOut;
  protected readonly Calendar      = Calendar;
  protected readonly Trash         = Trash;
  protected readonly Hash          = Hash;
  protected readonly ArrowRight    = ArrowRight;
  protected readonly Users         = Users;
  protected readonly ArrowLeft     = ArrowLeft;
  protected readonly AlertCircle   = AlertCircle;
  protected readonly AlertTriangle = AlertTriangle;
  protected readonly Copy          = Copy;
  protected readonly Check         = Check;
  protected readonly Wallet        = Wallet;
  protected readonly X             = X;

  private injector = inject(Injector);
  private fb       = inject(FormBuilder);
  tripForm: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    date: [new Date(), Validators.required]
  });
  private nudgeTimer?: ReturnType<typeof setTimeout>;
  private linkSuccessTimer?: ReturnType<typeof setTimeout>;

  get today(): Date {
    return new Date();
  }

  get isGuest(): boolean {
    return !!this.currentUser()?.isGuest;
  }

  ngOnInit() {
    const user$ = toObservable(this.authService._user, { injector: this.injector }).pipe(
      filter((user): user is AppUser => !!user)
    );

    // Keep currentUser synced so guest -> Google upgrades reflect immediately
    user$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(user => {
      this.currentUser.set(user);
    });

    user$.pipe(
      take(1),
      switchMap(user => {
        // Show nudge only if user has no UPI ID — auto-hide after 5s
        if (!user.upiId) {
          this.showUpiNudge.set(true);
          this.nudgeTimer = setTimeout(() => this.showUpiNudge.set(false), 5000);
        }

        return this.tripService.getMyTrips();
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(trips => {
      this.myTrips.set(trips);
      this.loading.set(false);
    });
  }

  ngOnDestroy() {
    if (this.nudgeTimer) clearTimeout(this.nudgeTimer);
    if (this.linkSuccessTimer) clearTimeout(this.linkSuccessTimer);
  }

  dismissNudge() {
    this.showUpiNudge.set(false);
    if (this.nudgeTimer) clearTimeout(this.nudgeTimer);
  }

  async createTrip() {
    if (this.tripForm.invalid) {
      this.tripForm.markAllAsTouched();
      return;
    }

    const { name, date } = this.tripForm.value;
    await this.tripService.createTrip(name, new Date(date));

    this.tripForm.reset({ name: '', date: new Date() });

    const modal = document.getElementById('create_trip_modal') as HTMLDialogElement;
    modal?.close();
  }

  openTrip(tripId?: string) {
    this.router.navigate(['/trip'], { queryParams: { id: tripId } });
  }

  openProfile() {
    this.router.navigate(['/profile']);
  }

  closeJoinModal() {
    const modal = document.getElementById('join_trip_modal') as HTMLDialogElement;
    modal?.close();
  }

  async joinTrip() {
    try {
      if (this.joinCode) {
        await this.tripService.joinTripByCode(this.joinCode);
        this.joinCode = '';
        this.closeJoinModal();
      }
    } catch (err: any) {
      alert(err.message);
      this.joinCode = '';
    }
  }

  shareCodeCopyToClipboard(text: string) {
    navigator.clipboard.writeText(text).then(() => {
      this.shareCodeCopied.set(text);
      setTimeout(() => this.shareCodeCopied.set(null), 2000);
    });
  }

  getDate(date: any): Date | null {
    if (!date) return null;
    if (date instanceof Date) return date;
    if (date?.toDate) return date.toDate();
    if (date?.seconds) return new Date(date.seconds * 1000);
    if (typeof date === 'string') return new Date(date);
    return null;
  }

  deleteTrip() {
    const id = this.selectedTripId();
    if (id) {
      this.tripService.deleteTrip(id);
      const modal = document.getElementById('delete_trip_modal') as HTMLDialogElement;
      modal?.close();
    }
  }

  async linkWithGoogle() {
    if (this.isLinkingGoogle()) return;
    this.linkError.set(null);
    this.linkSuccess.set(false);
    this.isLinkingGoogle.set(true);

    try {
      const updated = await this.authService.linkGuestWithGoogle();
      this.currentUser.set(updated);
      this.linkSuccess.set(true);

      const modal = document.getElementById('logout_modal') as HTMLDialogElement;
      modal?.close();

      if (this.linkSuccessTimer) clearTimeout(this.linkSuccessTimer);
      this.linkSuccessTimer = setTimeout(() => this.linkSuccess.set(false), 4000);
    } catch (error: any) {
      if (error?.code !== 'auth/popup-closed-by-user') {
        this.linkError.set(error?.message || 'Failed to link Google account. Please try again.');
      }
    } finally {
      this.isLinkingGoogle.set(false);
    }
  }

  logout() {
    this.authService.logout();
    const modal = document.getElementById('logout_modal') as HTMLDialogElement;
    modal?.close();
  }

  async openMembersModal(tripId?: string) {
    if (tripId) {
      this.userListSelectedTripId.set(tripId);
      this.membersModal.open();
    }
  }

  onUpiSaved(upiId: string) {
    this.currentUser.update(u => ({ ...u, upiId }));
    this.showUpiModal.set(false);
    this.dismissNudge();
  }

  onUpiRemoved() {
    this.currentUser.update(u => ({ ...u, upiId: undefined }));
  }
  protected cancelJoinTrip() {
    const modal = document.getElementById('join_trip_modal') as HTMLDialogElement;
    modal?.close();
    this.joinCode = null;
  }
}
