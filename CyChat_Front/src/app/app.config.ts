import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';
import { FirebaseAuthService } from './core/auth/firebase-auth.service';
import { ChatDataService } from './core/data/chat-data.service';
import { MockChatDataService } from './core/data/mock-chat-data.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: AuthService, useClass: FirebaseAuthService },
    { provide: ChatDataService, useClass: MockChatDataService },
  ],
};