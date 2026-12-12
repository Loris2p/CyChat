import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ChatDataService } from '../core/data/chat-data.service';
import { MockChatDataService } from '../core/data/mock-chat-data.service';
import { UserMenu } from './user-menu';

describe('UserMenu', () => {
  let component: UserMenu;
  let fixture: ComponentFixture<UserMenu>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserMenu],
      providers: [
        provideRouter([]),
        { provide: ChatDataService, useClass: MockChatDataService },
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
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserMenu);
    fixture.componentRef.setInput('user', {
      id: 'u1',
      pseudo: 'Alice',
      createdAt: '2026-12-10T00:00:00Z',
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
