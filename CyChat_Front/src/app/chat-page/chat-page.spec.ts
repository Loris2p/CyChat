import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { ChatDataService } from '../core/data/chat-data.service';
import { ChatPage } from './chat-page';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatPage],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(true),
            isReady: signal(true),
            waitUntilReady: () => Promise.resolve(),
            loginWithGoogle: () => Promise.resolve(),
            logout: () => Promise.resolve(),
            getIdToken: () => Promise.resolve('token'),
          },
        },
        {
          provide: ChatDataService,
          useValue: {
            getCurrentUser: () =>
              of({ id: 'u1', pseudo: 'Alice', createdAt: '2026-12-10T00:00:00Z' }),
            getMyServers: () => of([]),
            getChannels: () => of([]),
            getMembers: () => of([]),
            getMessages: () => of({ items: [], nextCursor: null }),
            getUsersByIds: () => of([]),
            getOnlineUserIds: () => of([]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
