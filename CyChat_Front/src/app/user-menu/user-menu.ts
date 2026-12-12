import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ChatDataService } from '../core/data/chat-data.service';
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
  private readonly data = inject(ChatDataService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly theme = inject(ThemeService);

  readonly user = input.required<User>();
  readonly profileUpdated = output<User>();

  protected readonly open = signal(false);
  protected readonly themeOptions = THEME_OPTIONS;
  protected readonly editingPseudo = signal(false);
  protected readonly pseudoDraft = signal('');
  protected readonly savingPseudo = signal(false);
  protected readonly pseudoError = signal('');

  protected toggle(): void {
    this.open.update((value) => !value);
    if (!this.open()) {
      this.editingPseudo.set(false);
      this.pseudoError.set('');
    }
  }

  protected close(restoreFocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    this.editingPseudo.set(false);
    this.pseudoError.set('');
    if (restoreFocus) this.trigger().nativeElement.focus();
  }

  protected startEditPseudo(): void {
    this.pseudoDraft.set(this.user().pseudo);
    this.pseudoError.set('');
    this.editingPseudo.set(true);
  }

  protected onPseudoInput(event: Event): void {
    this.pseudoDraft.set((event.target as HTMLInputElement).value);
  }

  protected savePseudo(event: Event): void {
    event.preventDefault();
    const trimmed = this.pseudoDraft().trim();
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(trimmed)) {
      this.pseudoError.set('3 à 32 caractères (lettres, chiffres, _, ., -).');
      return;
    }
    if (trimmed === this.user().pseudo) {
      this.editingPseudo.set(false);
      return;
    }
    this.savingPseudo.set(true);
    this.pseudoError.set('');
    this.data.updateProfile({ pseudo: trimmed }).subscribe({
      next: (updated) => {
        this.savingPseudo.set(false);
        this.editingPseudo.set(false);
        this.profileUpdated.emit(updated);
      },
      error: (err: unknown) => {
        this.savingPseudo.set(false);
        this.pseudoError.set(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
      },
    });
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