import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoginComponent } from './login-component';
import { AuthService } from '../../services/auth-service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authSpy: jasmine.SpyObj<AuthService>;

  beforeEach(async () => {
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', [
      'loginWithGoogle',
      'loginAsGuest',
      'logout',
    ]);
    authSpy.loginWithGoogle.and.resolveTo();
    authSpy.loginAsGuest.and.resolveTo();

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [{ provide: AuthService, useValue: authSpy }],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show guest form when Continue as Guest is clicked', () => {
    expect(component.showGuestForm()).toBeFalse();
    component.openGuestForm();
    fixture.detectChanges();
    expect(component.showGuestForm()).toBeTrue();
  });

  it('should reject empty or 1-character guest names', async () => {
    component.guestName.set(' ');
    await component.loginAsGuest();
    expect(component.errorMessage()).toBe('Please enter a name with at least 2 characters.');
    expect(authSpy.loginAsGuest).not.toHaveBeenCalled();

    component.guestName.set('A');
    await component.loginAsGuest();
    expect(component.errorMessage()).toBe('Please enter a name with at least 2 characters.');
    expect(authSpy.loginAsGuest).not.toHaveBeenCalled();
  });

  it('should call auth.loginAsGuest with trimmed display name', async () => {
    component.guestName.set('  Rahul  ');
    await component.loginAsGuest();
    expect(authSpy.loginAsGuest).toHaveBeenCalledOnceWith('Rahul');
    expect(component.errorMessage()).toBeNull();
    expect(component.isLoadingGuest()).toBeFalse();
  });

  it('should show error message when guest login fails', async () => {
    authSpy.loginAsGuest.and.rejectWith(new Error('Guest login is not enabled in Firebase Authentication yet.'));
    component.guestName.set('Rahul');
    await component.loginAsGuest();
    expect(component.errorMessage()).toBe('Guest login is not enabled in Firebase Authentication yet.');
    expect(component.isLoadingGuest()).toBeFalse();
  });

  it('should ignore popup-closed-by-user error on Google login', async () => {
    authSpy.loginWithGoogle.and.rejectWith({ code: 'auth/popup-closed-by-user' });
    await component.login();
    expect(component.errorMessage()).toBeNull();
    expect(component.isLoadingGoogle()).toBeFalse();
  });
});
