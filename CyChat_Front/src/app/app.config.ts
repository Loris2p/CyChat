import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { errorInterceptor } from './core/http/error.interceptor';
import { AuthService } from './core/auth/auth.service';
import { FirebaseAuthService } from './core/auth/firebase-auth.service';
import { ChatDataService } from './core/data/chat-data.service';
import { HttpChatDataService } from './core/data/http-chat-data.service';
import { MockChatDataService } from './core/data/mock-chat-data.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
    provideRouter(routes),
    { provide: AuthService, useClass: FirebaseAuthService },
    {
      provide: ChatDataService,
      useClass: environment.useMockData ? MockChatDataService : HttpChatDataService,
    },
  ],
};