import {Component, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {AuthService} from '../../services/auth-service';
import {AlertCircle, ArrowRight, LucideAngularModule, Plane, User} from 'lucide-angular';

@Component({
  selector: 'app-login-component',
  imports: [
    LucideAngularModule,
    FormsModule
  ],
  templateUrl: './login-component.html',
  styleUrl: './login-component.css',
})
export class LoginComponent {
  auth = inject(AuthService);

  showGuestForm = signal(false);
  guestName = signal('');
  isLoadingGoogle = signal(false);
  isLoadingGuest = signal(false);
  errorMessage = signal<string | null>(null);

  protected readonly Plane = Plane;
  protected readonly User = User;
  protected readonly ArrowRight = ArrowRight;
  protected readonly AlertCircle = AlertCircle;

  get isBusy(): boolean {
    return this.isLoadingGoogle() || this.isLoadingGuest();
  }

  async login() {
    if (this.isBusy) return;
    this.errorMessage.set(null);
    this.isLoadingGoogle.set(true);
    try {
      await this.auth.loginWithGoogle();
    } catch (error: any) {
      if (error?.code !== 'auth/popup-closed-by-user') {
        this.errorMessage.set(error?.message || 'Google login failed. Please try again.');
      }
    } finally {
      this.isLoadingGoogle.set(false);
    }
  }

  openGuestForm() {
    this.errorMessage.set(null);
    this.showGuestForm.set(true);
  }

  async loginAsGuest() {
    if (this.isBusy) return;

    const trimmed = this.guestName().trim();
    if (trimmed.length < 2) {
      this.errorMessage.set('Please enter a name with at least 2 characters.');
      return;
    }

    this.errorMessage.set(null);
    this.isLoadingGuest.set(true);
    try {
      await this.auth.loginAsGuest(trimmed);
    } catch (error: any) {
      this.errorMessage.set(error?.message || 'Guest login failed. Please try again.');
    } finally {
      this.isLoadingGuest.set(false);
    }
  }

  logout() {
    this.auth.logout();
  }
}
