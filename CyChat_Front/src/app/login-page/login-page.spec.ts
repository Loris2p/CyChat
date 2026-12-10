import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { LoginPage } from './login-page';

class StubAuthService extends AuthService {
  readonly isAuthenticated = signal(false).asReadonly();
  readonly isReady = signal(true).asReadonly();
  loginImpl: () => Promise<void> = () => Promise.resolve();

  waitUntilReady(): Promise<void> {
    return Promise.resolve();
  }

  loginWithGoogle(): Promise<void> {
    return this.loginImpl();
  }

  logout(): Promise<void> {
    return Promise.resolve();
  }

  getIdToken(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let auth: StubAuthService;
  let router: Router;

  beforeEach(async () => {
    auth = new StubAuthService();
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
  });

  it('should render title, google button and back link', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Connexion à CyChat');
    expect(el.querySelector('button.google-btn')).toBeTruthy();
    expect(el.querySelector('a[href="/"]')).toBeTruthy();
  });

  it('should navigate to /chat after successful Google login', async () => {
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const btn = fixture.nativeElement.querySelector('button.google-btn') as HTMLButtonElement;

    btn.click();
    await fixture.whenStable();

    expect(navSpy).toHaveBeenCalledWith('/chat');
  });

  it('should show an error alert when popup is closed by user', async () => {
    auth.loginImpl = () => Promise.reject({ code: 'auth/popup-closed-by-user' });
    const btn = fixture.nativeElement.querySelector('button.google-btn') as HTMLButtonElement;

    btn.click();
    await fixture.whenStable();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
    expect(alert?.textContent).toContain('Connexion annulée.');
  });
});
