import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { ApiError } from '../core/data/api-error';
import { ChatDataService } from '../core/data/chat-data.service';
import { Member, Server } from '../core/models/chat.models';
import { ToastService } from '../core/notifications/toast.service';
import { ChatPage } from './chat-page';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;
  let toast: ToastService;
  let dataMock: {
    getCurrentUser: ReturnType<typeof vi.fn>;
    getMyServers: ReturnType<typeof vi.fn>;
    getChannels: ReturnType<typeof vi.fn>;
    getMembers: ReturnType<typeof vi.fn>;
    getMessages: ReturnType<typeof vi.fn>;
    getUsersByIds: ReturnType<typeof vi.fn>;
    getOnlineUserIds: ReturnType<typeof vi.fn>;
    updateMemberRole: ReturnType<typeof vi.fn>;
    removeMember: ReturnType<typeof vi.fn>;
  };

  const server: Server = {
    id: 'srv-1',
    name: 'CY Tech',
    myRole: 'ADMIN',
    createdAt: '2026-12-10T00:00:00Z',
  };

  const initialMembers: Member[] = [
    {
      user: { id: 'u1', pseudo: 'Alice', createdAt: '2026-12-10T00:00:00Z' },
      role: 'ADMIN',
      joinedAt: '2026-12-10T00:00:00Z',
    },
    {
      user: { id: 'u2', pseudo: 'Bob', createdAt: '2026-12-10T00:00:00Z' },
      role: 'MEMBER',
      joinedAt: '2026-12-10T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    dataMock = {
      getCurrentUser: vi
        .fn()
        .mockReturnValue(of({ id: 'u1', pseudo: 'Alice', createdAt: '2026-12-10T00:00:00Z' })),
      getMyServers: vi.fn().mockReturnValue(of([server])),
      getChannels: vi
        .fn()
        .mockReturnValue(of([{ id: 'ch-1', serverId: 'srv-1', name: 'general', createdAt: '2026-12-10T00:00:00Z' }])),
      getMembers: vi.fn().mockReturnValue(of(initialMembers)),
      getMessages: vi.fn().mockReturnValue(of({ items: [], nextCursor: null })),
      getUsersByIds: vi.fn().mockReturnValue(of([])),
      getOnlineUserIds: vi.fn().mockReturnValue(of(['u1', 'u2'])),
      updateMemberRole: vi.fn().mockReturnValue(
        of({ ...initialMembers[1], role: 'ADMIN' }),
      ),
      removeMember: vi.fn().mockReturnValue(of(undefined)),
    };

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
        { provide: ChatDataService, useValue: dataMock },
      ],
    }).compileComponents();

    toast = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ChatPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('promotes a member and shows a success toast', () => {
    const btn = fixture.nativeElement.querySelector(
      'button[aria-label="Promouvoir Bob administrateur"]',
    ) as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();

    expect(dataMock.updateMemberRole).toHaveBeenCalledWith('srv-1', 'u2', 'ADMIN');
    expect(toast.toasts().some((t) => t.level === 'success' && t.message.includes('Bob'))).toBe(true);
  });

  it('shows error toast when role change fails with 409', () => {
    dataMock.updateMemberRole.mockReturnValueOnce(
      throwError(() => new ApiError(409, 'Impossible de rétrograder le dernier administrateur.')),
    );

    const btn = fixture.nativeElement.querySelector(
      'button[aria-label="Promouvoir Bob administrateur"]',
    ) as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();

    expect(
      toast.toasts().some((t) => t.level === 'error' && t.message.includes('dernier administrateur')),
    ).toBe(true);
  });

  it('removes a member after confirmation', () => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);

    const btn = fixture.nativeElement.querySelector(
      'button[aria-label="Exclure Bob"]',
    ) as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();

    expect(dataMock.removeMember).toHaveBeenCalledWith('srv-1', 'u2');
    expect(toast.toasts().some((t) => t.level === 'success' && t.message.includes('exclu'))).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('Bob');
  });
});
