import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { ApiError } from '../core/data/api-error';
import { ChatDataService } from '../core/data/chat-data.service';
import { Member, Server } from '../core/models/chat.models';
import { ToastService } from '../core/notifications/toast.service';
import { SseConnectionState, SseEvent, SseService } from '../core/realtime/sse.service';
import { ChatPage } from './chat-page';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;
  let toast: ToastService;
  let sseEvents$: Subject<SseEvent>;
  let sseMock: {
    connectionState: ReturnType<typeof signal<SseConnectionState>>;
    events$: ReturnType<Subject<SseEvent>['asObservable']>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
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
    sseEvents$ = new Subject<SseEvent>();
    sseMock = {
      connectionState: signal<SseConnectionState>('connected'),
      events$: sseEvents$.asObservable(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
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
        { provide: SseService, useValue: sseMock },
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

  it('appends realtime message.created without duplicating and ignores other channels', () => {
    sseEvents$.next({
      type: 'message.created',
      data: {
        id: 'msg-1',
        channelId: 'ch-1',
        authorId: 'u2',
        content: 'Bonjour en direct',
        createdAt: '2026-12-12T10:00:00Z',
      },
    });
    sseEvents$.next({
      type: 'message.created',
      data: {
        id: 'msg-1',
        channelId: 'ch-1',
        authorId: 'u2',
        content: 'Bonjour en direct',
        createdAt: '2026-12-12T10:00:00Z',
      },
    });
    sseEvents$.next({
      type: 'message.created',
      data: {
        id: 'msg-other',
        channelId: 'ch-999',
        authorId: 'u2',
        content: 'Autre salon',
        createdAt: '2026-12-12T10:00:01Z',
      },
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text.match(/Bonjour en direct/g)?.length).toBe(1);
    expect(text).not.toContain('Autre salon');
  });

  it('updates and removes messages on message.updated and message.deleted events', () => {
    sseEvents$.next({
      type: 'message.created',
      data: {
        id: 'msg-2',
        channelId: 'ch-1',
        authorId: 'u2',
        content: 'Version initiale',
        createdAt: '2026-12-12T10:00:00Z',
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Version initiale');

    sseEvents$.next({
      type: 'message.updated',
      data: {
        id: 'msg-2',
        channelId: 'ch-1',
        authorId: 'u2',
        content: 'Version modifiée',
        createdAt: '2026-12-12T10:00:00Z',
      },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Version initiale');
    expect(fixture.nativeElement.textContent).toContain('Version modifiée');

    sseEvents$.next({
      type: 'message.deleted',
      data: { id: 'msg-2', channelId: 'ch-1' },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Version modifiée');
  });

  it('updates online users on presence.updated events', () => {
    sseEvents$.next({
      type: 'presence.updated',
      data: { userId: 'u2', online: false },
    });
    fixture.detectChanges();
    expect(component['onlineUserIds']()).toEqual(['u1']);

    sseEvents$.next({
      type: 'presence.updated',
      data: { userId: 'u2', online: true },
    });
    fixture.detectChanges();
    expect(component['onlineUserIds']()).toEqual(['u1', 'u2']);
  });
});
