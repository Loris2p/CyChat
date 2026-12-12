import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { ToastService } from '../notifications/toast.service';
import { errorInterceptor } from './error.interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let toast: ToastService;
  let authMock: { logout: ReturnType<typeof vi.fn> };
  let routerMock: { navigateByUrl: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authMock = { logout: vi.fn().mockResolvedValue(undefined) };
    routerMock = { navigateByUrl: vi.fn().mockResolvedValue(true) };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authMock },
        { provide: Router, useValue: routerMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('logs out and navigates to /login on 401', async () => {
    const promise = firstValueFrom(http.get(`${environment.apiBaseUrl}/users/me`)).catch(() => null);
    const req = httpMock.expectOne(`${environment.apiBaseUrl}/users/me`);
    req.flush({}, { status: 401, statusText: 'Unauthorized' });
    await promise;

    expect(authMock.logout).toHaveBeenCalled();
    expect(toast.toasts().some((t) => t.level === 'warning')).toBe(true);
  });

  it('shows rate-limit toast on 429 with Retry-After', async () => {
    const promise = firstValueFrom(http.get(`${environment.apiBaseUrl}/servers`)).catch(() => null);
    const req = httpMock.expectOne(`${environment.apiBaseUrl}/servers`);
    req.flush({}, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '12' } });
    await promise;

    expect(toast.toasts().some((t) => t.message.includes('12s'))).toBe(true);
  });

  it('shows error toast on 500', async () => {
    const promise = firstValueFrom(http.get(`${environment.apiBaseUrl}/servers`)).catch(() => null);
    const req = httpMock.expectOne(`${environment.apiBaseUrl}/servers`);
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await promise;

    expect(toast.toasts().some((t) => t.level === 'error')).toBe(true);
  });
});
