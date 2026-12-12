import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { SseEvent, SseService } from './sse.service';

class StubAuthService extends AuthService {
  readonly isAuthenticated = signal(true).asReadonly();
  readonly isReady = signal(true).asReadonly();
  token: string | null = 'test-firebase-jwt';

  waitUntilReady(): Promise<void> {
    return Promise.resolve();
  }

  loginWithGoogle(): Promise<void> {
    return Promise.resolve();
  }

  logout(): Promise<void> {
    return Promise.resolve();
  }

  getIdToken(): Promise<string | null> {
    return Promise.resolve(this.token);
  }
}

function createSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('SseService', () => {
  let service: SseService;
  let auth: StubAuthService;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    originalFetch = globalThis.fetch;
    auth = new StubAuthService();

    TestBed.configureTestingModule({
      providers: [SseService, { provide: AuthService, useValue: auth }],
    });
    service = TestBed.inject(SseService);
  });

  afterEach(() => {
    service.disconnect();
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('connects with Bearer token, parses SSE frames, and ignores keepalive comments', async () => {
    const received: SseEvent[] = [];
    const sub = service.events$.subscribe((event) => received.push(event));

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        createSseStream([
          ':keepalive\n\n',
          'id: evt-1\nevent: message.created\ndata: {"id":"m1","channelId":"c1","authorId":"u1","content":"Salut","createdAt":"2026-12-12T10:00:00Z"}\n\n',
          'id: evt-2\nevent: presence.updated\ndata: {"userId":"u2","online":true}\n\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    service.connect();
    await vi.waitFor(() => expect(received.length).toBe(2));

    expect(fetchMock).toHaveBeenCalledWith(
      `${environment.apiBaseUrl}/stream/events`,
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Accept: 'text/event-stream',
          Authorization: 'Bearer test-firebase-jwt',
        }),
      }),
    );

    expect(received[0]).toEqual({
      type: 'message.created',
      data: {
        id: 'm1',
        channelId: 'c1',
        authorId: 'u1',
        content: 'Salut',
        createdAt: '2026-12-12T10:00:00Z',
      },
    });
    expect(received[1]).toEqual({
      type: 'presence.updated',
      data: { userId: 'u2', online: true },
    });

    sub.unsubscribe();
  });

  it('reconnects with Last-Event-ID and exponential backoff when the stream ends', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          createSseStream(['id: evt-42\nevent: message.deleted\ndata: {"id":"m1","channelId":"c1"}\n\n']),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(createSseStream([':keepalive\n\n']), { status: 200 }),
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    service.connect();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(service.connectionState()).toBe('reconnecting'));

    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    const secondCallInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect((secondCallInit.headers as Record<string, string>)['Last-Event-ID']).toBe('evt-42');
  });

  it('transitions to disconnected and aborts active requests on disconnect()', async () => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    service.connect();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(service.connectionState()).toBe('connecting');

    service.disconnect();
    expect(service.connectionState()).toBe('disconnected');
  });
});
