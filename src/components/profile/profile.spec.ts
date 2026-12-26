import {ComponentFixture, TestBed} from '@angular/core/testing';
import {signal} from '@angular/core';
import {of} from 'rxjs';
import {provideRouter} from '@angular/router';
import {Profile} from './profile';
import {AuthService} from '../../services/auth-service';
import {TripService} from '../../services/trip-service';
import {ProfileSummaryService} from '../../services/profile-summary-service';
import {UpiService} from '../../services/upi-service';
import {AppUser} from '../../models/app-user';
import {PRESET_AVATARS} from '../../constants/avatars';

describe('Profile', () => {
  let component: Profile;
  let fixture: ComponentFixture<Profile>;
  let authSpy: jasmine.SpyObj<AuthService> & { _user: ReturnType<typeof signal<AppUser | null | undefined>> };
  let tripSpy: jasmine.SpyObj<TripService>;
  let summarySpy: jasmine.SpyObj<ProfileSummaryService>;
  let upiSpy: jasmine.SpyObj<UpiService>;

  const mockUser: AppUser = {
    uid: 'u1',
    name: 'Karan',
    email: 'karan@example.com',
    photoURL: 'https://example.com/google.jpg',
    googlePhotoURL: 'https://example.com/google.jpg',
    avatarType: 'google',
    isGuest: false,
  };

  beforeEach(async () => {
    const userSignal = signal<AppUser | null | undefined>(mockUser);
    authSpy = Object.assign(
      jasmine.createSpyObj<AuthService>('AuthService', [
        'updateUserProfile',
        'linkGuestWithGoogle',
        'logout',
      ]),
      { _user: userSignal }
    );
    authSpy.updateUserProfile.and.resolveTo();

    tripSpy = jasmine.createSpyObj<TripService>('TripService', ['getMyTrips']);
    tripSpy.getMyTrips.and.returnValue(of([]));

    summarySpy = jasmine.createSpyObj<ProfileSummaryService>('ProfileSummaryService', ['loadProfileSummary']);
    summarySpy.loadProfileSummary.and.resolveTo({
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

    upiSpy = jasmine.createSpyObj<UpiService>('UpiService', ['validateUpiId', 'saveUpiId', 'removeUpiId']);
    upiSpy.validateUpiId.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authSpy },
        { provide: TripService, useValue: tripSpy },
        { provide: ProfileSummaryService, useValue: summarySpy },
        { provide: UpiService, useValue: upiSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load current user', () => {
    expect(component).toBeTruthy();
    expect(component.currentUser()?.uid).toBe('u1');
  });

  it('should validate display name before saving', async () => {
    component.startEditName();
    component.draftName.set(' A ');
    await component.saveName();

    expect(component.nameError()).toBe('Please enter a name with at least 2 characters.');
    expect(authSpy.updateUserProfile).not.toHaveBeenCalled();

    component.draftName.set('  Karan V  ');
    await component.saveName();

    expect(authSpy.updateUserProfile).toHaveBeenCalledOnceWith('u1', { name: 'Karan V' });
    expect(component.currentUser()?.name).toBe('Karan V');
    expect(component.isEditingName()).toBeFalse();
  });

  it('should save preset avatar, initials, and Google photo selections', async () => {
    component.openAvatarPicker();

    const mountain = PRESET_AVATARS[1];
    component.selectPresetAvatar(mountain);
    await component.saveAvatar();
    expect(authSpy.updateUserProfile).toHaveBeenCalledWith('u1', {
      avatarType: 'preset',
      photoURL: mountain.url,
    });
    expect(component.currentUser()?.photoURL).toBe(mountain.url);

    component.openAvatarPicker();
    component.selectInitialsAvatar();
    await component.saveAvatar();
    expect(authSpy.updateUserProfile).toHaveBeenCalledWith('u1', {
      avatarType: 'initials',
      photoURL: null,
    });
    expect(component.currentUser()?.photoURL).toBeNull();

    component.openAvatarPicker();
    component.selectGoogleAvatar();
    await component.saveAvatar();
    expect(authSpy.updateUserProfile).toHaveBeenCalledWith('u1', {
      avatarType: 'google',
      photoURL: 'https://example.com/google.jpg',
    });
    expect(component.currentUser()?.photoURL).toBe('https://example.com/google.jpg');
  });

  it('should toggle between pay and get balance tabs', () => {
    expect(component.activeTab()).toBe('pay');
    component.activeTab.set('get');
    expect(component.activeTab()).toBe('get');
  });
});
