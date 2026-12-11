import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

class StubAuthService extends AuthService {
  readonly isAuthenticated = signal(true).asReadonly();
  readonly isReady = signal(true).asReadonly();
  token: string | null = 'test-firebase-jwt';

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
    return Promise.resolve(this.token);
  }
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: StubAuthService;

  beforeEach(() => {
    auth = new StubAuthService();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('attaches Bearer token for requests targeting apiBaseUrl', async () => {
    const url = `${environment.apiBaseUrl}/users/me`;
    const responsePromise = firstValueFrom(http.get(url));

    await Promise.resolve();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer test-firebase-jwt');
    req.flush({ id: 'u1' });

    await expect(responsePromise).resolves.toEqual({ id: 'u1' });
  });

  it('does not attach Authorization header for external URLs', async () => {
    const url = 'https://example.com/public';
    const responsePromise = firstValueFrom(http.get(url));

    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ ok: true });

    await expect(responsePromise).resolves.toEqual({ ok: true });
  });

  it('does not attach Authorization header when token is null', async () => {
    auth.token = null;
    const url = `${environment.apiBaseUrl}/users/me`;
    const responsePromise = firstValueFrom(http.get(url));

    await Promise.resolve();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ id: 'u1' });

    await expect(responsePromise).resolves.toEqual({ id: 'u1' });
  });
});
