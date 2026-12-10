import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeMode, ThemeService } from '../core/theme/theme.service';

@Component({
  selector: 'home-page',
  imports: [RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  protected readonly theme = inject(ThemeService);

  protected readonly themeModes: { mode: ThemeMode; label: string }[] = [
    { mode: 'light', label: 'Clair' },
    { mode: 'dark', label: 'Sombre' },
    { mode: 'system', label: 'Système' },
  ];
}
