import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { NotFoundPage } from './not-found-page';

class StubAuthService extends AuthService {
  private readonly authenticated = signal(false);
  readonly isAuthenticated = this.authenticated.asReadonly();
  readonly isReady = signal(true).asReadonly();

  setAuthenticated(value: boolean): void {
    this.authenticated.set(value);
  }

  waitUntilReady(): Promise<void> {
    return Promise.resolve();
  }

  loginWithGoogle(): Promise<void> {
    return Promise.resolve();
  }

  logout(): Promise<void> {
    return Promise.resolve();
  }

  getIdToken(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

describe('NotFoundPage', () => {
  let fixture: ComponentFixture<NotFoundPage>;
  let auth: StubAuthService;

  beforeEach(async () => {
    auth = new StubAuthService();
    await TestBed.configureTestingModule({
      imports: [NotFoundPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundPage);
    await fixture.whenStable();
  });

  it('should link to home when unauthenticated', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Page introuvable');
    const link = el.querySelector('a.primary') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/');
    expect(link.textContent?.trim()).toBe("Retour à l'accueil");
  });

  it('should link to chat when authenticated', async () => {
    auth.setAuthenticated(true);
    await fixture.whenStable();

    const link = fixture.nativeElement.querySelector('a.primary') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/chat');
    expect(link.textContent?.trim()).toBe('Retour au chat');
  });
});
