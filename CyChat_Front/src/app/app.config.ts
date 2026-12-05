import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { ChatDataService } from './core/data/chat-data.service';
import { MockChatDataService } from './core/data/mock-chat-data.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: ChatDataService, useClass: MockChatDataService },
  ],
};