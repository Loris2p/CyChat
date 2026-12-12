import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { ToastService } from '../notifications/toast.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) {
    return next(req);
  }

  const toast = inject(ToastService);
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 401) {
          toast.warning('Session expirée. Veuillez vous reconnecter.');
          void auth.logout().then(() => router.navigateByUrl('/login'));
        } else if (err.status === 429) {
          const retryAfter = err.headers?.get('Retry-After');
          toast.warning(
            retryAfter
              ? `Trop de requêtes. Réessayez dans ${retryAfter}s.`
              : 'Trop de requêtes. Patientez quelques secondes.',
          );
        } else if (err.status === 0) {
          toast.error('Impossible de joindre le serveur. Vérifiez votre connexion.');
        } else if (err.status >= 500) {
          toast.error('Le serveur rencontre une erreur temporaire.');
        }
      }
      return throwError(() => err);
    }),
  );
};
