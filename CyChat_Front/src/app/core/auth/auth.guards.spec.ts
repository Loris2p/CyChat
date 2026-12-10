import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

class StubAuthService extends AuthService {
  private readonly authenticated = signal(false);
  private readonly ready = signal(true);

  readonly isAuthenticated = this.authenticated.asReadonly();
  readonly isReady = this.ready.asReadonly();

  setAuthenticated(value: boolean): void {
    this.authenticated.set(value);
  }

  waitUntilReady(): Promise<void> {
    return Promise.resolve();
  }

  loginWithGoogle(): Promise<void> {
    this.authenticated.set(true);
    return Promise.resolve();
  }

  logout(): Promise<void> {
    this.authenticated.set(false);
    return Promise.resolve();
  }

  getIdToken(): Promise<string | null> {
    return Promise.resolve(this.authenticated() ? 'fake-token' : null);
  }
}

describe('auth guards', () => {
  let auth: StubAuthService;
  let router: Router;
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  beforeEach(() => {
    auth = new StubAuthService();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    router = TestBed.inject(Router);
  });

  describe('authGuard', () => {
    it('allows navigation when authenticated', async () => {
      auth.setAuthenticated(true);
      const result = await TestBed.runInInjectionContext(() => authGuard(route, state));
      expect(result).toBe(true);
    });

    it('redirects to /login when not authenticated', async () => {
      auth.setAuthenticated(false);
      const result = await TestBed.runInInjectionContext(() => authGuard(route, state));
      expect(result).toBeInstanceOf(UrlTree);
      expect(router.serializeUrl(result as UrlTree)).toBe('/login');
    });
  });

  describe('guestGuard', () => {
    it('allows navigation when not authenticated', async () => {
      auth.setAuthenticated(false);
      const result = await TestBed.runInInjectionContext(() => guestGuard(route, state));
      expect(result).toBe(true);
    });

    it('redirects to /chat when authenticated', async () => {
      auth.setAuthenticated(true);
      const result = await TestBed.runInInjectionContext(() => guestGuard(route, state));
      expect(result).toBeInstanceOf(UrlTree);
      expect(router.serializeUrl(result as UrlTree)).toBe('/chat');
    });
  });
});
