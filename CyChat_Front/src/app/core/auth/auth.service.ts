import { Signal } from '@angular/core';

export abstract class AuthService {
  abstract readonly isAuthenticated: Signal<boolean>;
  abstract readonly isReady: Signal<boolean>;
  abstract waitUntilReady(): Promise<void>;
  abstract loginWithGoogle(): Promise<void>;
  abstract logout(): Promise<void>;
  abstract getIdToken(): Promise<string | null>;
}
