import { Injectable, effect, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'cychat-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly mode = signal<ThemeMode>(this.load());

  constructor() {
    effect(() => {
      const m = this.mode();
      const root = document.documentElement;
      if (m === 'system') root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', m);
      this.save(m);
    });
  }

  set(mode: ThemeMode) { this.mode.set(mode); }

  private load(): ThemeMode {
    try {
      const v = localStorage.getItem(KEY);
      if (v === 'light' || v === 'dark' || v === 'system') return v;
    } catch { /* ignoré */ }
    return 'system';
  }

  private save(m: ThemeMode) {
    try { localStorage.setItem(KEY, m); } catch { /* ignoré */ }
  }
}