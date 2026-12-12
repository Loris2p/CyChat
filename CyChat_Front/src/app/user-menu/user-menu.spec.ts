import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ChatDataService } from '../core/data/chat-data.service';
import { MockChatDataService } from '../core/data/mock-chat-data.service';
import { SseConnectionState, SseService } from '../core/realtime/sse.service';
import { UserMenu } from './user-menu';

describe('UserMenu', () => {
  let component: UserMenu;
  let fixture: ComponentFixture<UserMenu>;
  let connectionState: ReturnType<typeof signal<SseConnectionState>>;

  beforeEach(async () => {
    connectionState = signal<SseConnectionState>('disconnected');

    await TestBed.configureTestingModule({
      imports: [UserMenu],
      providers: [
        provideRouter([]),
        { provide: ChatDataService, useClass: MockChatDataService },
        {
          provide: SseService,
          useValue: {
            connectionState: connectionState.asReadonly(),
          },
        },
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
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('displays realtime connection status label and dot state', () => {
    const statusEl = fixture.nativeElement.querySelector('.connection-status') as HTMLElement;
    const dotEl = fixture.nativeElement.querySelector('.status-dot') as HTMLElement;

    expect(statusEl.textContent?.trim()).toBe('Hors ligne');
    expect(dotEl.getAttribute('data-state')).toBe('disconnected');

    connectionState.set('reconnecting');
    fixture.detectChanges();
    expect(statusEl.textContent?.trim()).toBe('Reconnexion…');
    expect(dotEl.getAttribute('data-state')).toBe('reconnecting');

    connectionState.set('connected');
    fixture.detectChanges();
    expect(statusEl.textContent?.trim()).toBe('Connecté');
    expect(dotEl.getAttribute('data-state')).toBe('connected');
  });
});
