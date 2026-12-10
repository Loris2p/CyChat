import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [guestGuard],
    loadComponent: () => import('./home-page/home-page').then((m) => m.HomePage),
  },
  {
    path: 'chat',
    canActivate: [authGuard],
    loadComponent: () => import('./chat-page/chat-page').then((m) => m.ChatPage),
  },
];
