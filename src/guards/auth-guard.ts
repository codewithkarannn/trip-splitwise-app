import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { authState } from '@angular/fire/auth';
import { map } from 'rxjs/operators';

export const PENDING_JOIN_CODE_KEY = 'pendingJoinCode';

function savePendingJoinCode(url: string) {
  try {
    const queryIndex = url.indexOf('?');
    if (queryIndex === -1) return;
    const params = new URLSearchParams(url.slice(queryIndex + 1));
    const code = params.get('join')?.trim().toUpperCase();
    if (code) {
      sessionStorage.setItem(PENDING_JOIN_CODE_KEY, code);
    }
  } catch {
    // Ignore storage access errors
  }
}

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);

  return authState(auth).pipe(
    map(user => {
      if (user) {
        return true;
      }

      if (state?.url) {
        savePendingJoinCode(state.url);
      }
      router.navigate(['/login']);
      return false;
    })
  );
};
