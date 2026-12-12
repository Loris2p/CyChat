import { Injectable, signal } from '@angular/core';

export type ToastLevel = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: number;
  message: string;
  level: ToastLevel;
}

const DEFAULT_DURATION_MS = 5000;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly toasts = signal<Toast[]>([]);

  show(message: string, level: ToastLevel = 'info', durationMs = DEFAULT_DURATION_MS): number {
    const id = this.nextId++;
    this.toasts.update((list) => [...list.slice(-3), { id, message, level }]);

    if (durationMs > 0) {
      const timer = setTimeout(() => this.dismiss(id), durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  info(message: string, durationMs?: number): number {
    return this.show(message, 'info', durationMs);
  }

  success(message: string, durationMs?: number): number {
    return this.show(message, 'success', durationMs);
  }

  warning(message: string, durationMs?: number): number {
    return this.show(message, 'warning', durationMs);
  }

  error(message: string, durationMs?: number): number {
    return this.show(message, 'error', durationMs);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
