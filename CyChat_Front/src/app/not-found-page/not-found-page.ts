import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';

@Component({
  selector: 'not-found-page',
  imports: [RouterLink, ThemeSwitcher],
  templateUrl: './not-found-page.html',
  styleUrl: './not-found-page.css',
})
export class NotFoundPage {
  private readonly auth = inject(AuthService);

  protected readonly backRoute = computed(() =>
    this.auth.isAuthenticated() ? '/chat' : '/',
  );

  protected readonly backLabel = computed(() =>
    this.auth.isAuthenticated() ? 'Retour au chat' : "Retour à l'accueil",
  );
}
