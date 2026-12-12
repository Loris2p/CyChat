import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';

@Component({
  selector: 'login-page',
  imports: [RouterLink, ThemeSwitcher],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected async onLoginWithGoogle(): Promise<void> {
    if (this.loading()) return;

    this.loading.set(true);
    this.errorMessage.set('');

    try {
      await this.auth.loginWithGoogle();
      await this.router.navigateByUrl(this.returnUrl());
    } catch (err: unknown) {
      this.errorMessage.set(this.formatError(err));
    } finally {
      this.loading.set(false);
    }
  }

  private returnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') ? url : '/chat';
  }

  private formatError(err: unknown): string {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      const code = (err as { code?: unknown }).code;
      if (code === 'auth/popup-closed-by-user') {
        return 'Connexion annulée.';
      }
      if (code === 'auth/popup-blocked') {
        return 'La fenêtre de connexion a été bloquée par le navigateur.';
      }
    }
    return 'Impossible de se connecter avec Google. Veuillez réessayer.';
  }
}
