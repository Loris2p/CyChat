import { Routes, Router } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { inject } from '@angular/core';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [guestGuard],
    loadComponent: () => import('./home-page/home-page').then((m) => m.HomePage),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./login-page/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'chat',
    canActivate: [authGuard],
    loadComponent: () => import('./chat-page/chat-page').then((m) => m.ChatPage),
  },
  {
    path: 'invite/:code',
    redirectTo: ({ params }) =>
      inject(Router).createUrlTree(['/chat'], { queryParams: { invite: params['code'] } }),
  },
  {
    path: '**',
    loadComponent: () => import('./not-found-page/not-found-page').then((m) => m.NotFoundPage),
  },
];
