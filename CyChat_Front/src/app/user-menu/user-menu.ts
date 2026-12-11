import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { User } from '../core/models/chat.models';
import { ThemeMode, ThemeService } from '../core/theme/theme.service';
import { Avatar } from '../avatar/avatar'; 

interface ThemeOption {
  mode: ThemeMode;
  label: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  { mode: 'light', label: 'Clair' },
  { mode: 'dark', label: 'Sombre' },
  { mode: 'system', label: 'Système' },
];

@Component({
  selector: 'user-menu',
  imports: [Avatar],
  templateUrl: './user-menu.html',
  styleUrl: './user-menu.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'close(true)',
  },
})
export class UserMenu {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly theme = inject(ThemeService);

  readonly user = input.required<User>();

  protected readonly open = signal(false);
  protected readonly themeOptions = THEME_OPTIONS;

  protected toggle(): void {
    this.open.update((value) => !value);
  }

  protected close(restoreFocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    if (restoreFocus) this.trigger().nativeElement.focus();
  }

  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  protected async onLogout(): Promise<void> {
    this.close();
    await this.auth.logout();
    await this.router.navigateByUrl('/');
  }
}