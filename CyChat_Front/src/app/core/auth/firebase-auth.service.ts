import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User as FirebaseUser,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

@Injectable()
export class FirebaseAuthService extends AuthService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth: Auth;
  private readonly firebaseUser = signal<FirebaseUser | null>(null);
  private readonly readySignal = signal(false);
  private readonly readyPromise: Promise<void>;

  readonly isAuthenticated = computed(() => this.firebaseUser() !== null);
  readonly isReady = this.readySignal.asReadonly();

  constructor() {
    super();
    const app = getApps().length > 0 ? getApp() : initializeApp(environment.firebase);
    this.auth = getAuth(app);

    let resolveReady!: () => void;
    this.readyPromise = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });

    const unsubscribe = onAuthStateChanged(this.auth, (user) => {
      this.firebaseUser.set(user);
      if (!this.readySignal()) {
        this.readySignal.set(true);
        resolveReady();
      }
    });

    this.destroyRef.onDestroy(() => unsubscribe());
  }

  waitUntilReady(): Promise<void> {
    return this.readyPromise;
  }

  async loginWithGoogle(): Promise<void> {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(this.auth, provider);
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
  }

  async getIdToken(): Promise<string | null> {
    const current = this.auth.currentUser;
    return current ? current.getIdToken() : null;
  }
}
