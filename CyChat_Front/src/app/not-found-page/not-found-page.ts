import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'not-found-page',
  imports: [RouterLink],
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
