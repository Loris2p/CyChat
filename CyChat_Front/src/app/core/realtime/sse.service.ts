import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { Message } from '../models/chat.models';
import { Role } from 'firebase/ai';

export type SseConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export type SseEvent =
  | { type: 'message.created'; data: Message }
  | { type: 'message.updated'; data: Message }
  | { type: 'message.deleted'; data: { id: string; channelId: string } }
  | { type: 'presence.updated'; data: { userId: string; online: boolean } }
  | { type: 'member.joined'; data: { userId: string } }
  | { type: 'member.left'; data: { userId: string } }
  | { type: 'member.role_changed'; data: { serverId: string; userId: string; role: Role } }

const KNOWN_EVENT_TYPES = new Set<SseEvent['type']>([
  'message.created',
  'message.updated',
  'message.deleted',
  'presence.updated',
  'member.joined',
  'member.left',
  'member.role_changed',
]);

const INITIAL_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class SseService {
  private readonly auth = inject(AuthService);

  private readonly _connectionState = signal<SseConnectionState>('disconnected');
  readonly connectionState = this._connectionState.asReadonly();

  private readonly eventsSubject = new Subject<SseEvent>();
  readonly events$ = this.eventsSubject.asObservable();

  private abortController: AbortController | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isStopped = true;
  private lastEventId: string | null = null;
  private reconnectAttempts = 0;

  connect(): void {
    if (!this.isStopped) {
      return;
    }

    this.isStopped = false;
    if (environment.useMockData) {
      this._connectionState.set('connected');
      return;
    }

    void this.openStream();
  }

  disconnect(): void {
    this.isStopped = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.abortController?.abort();
    this.abortController = null;
    this.reconnectAttempts = 0;
    this._connectionState.set('disconnected');
  }

  private async openStream(): Promise<void> {
    if (this.isStopped) {
      return;
    }

    this._connectionState.set(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting');

    try {
      const token = await this.auth.getIdToken();
      if (this.isStopped) {
        return;
      }
      if (!token) {
        this.scheduleReconnect();
        return;
      }

      const controller = new AbortController();
      this.abortController = controller;

      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      };
      if (this.lastEventId) {
        headers['Last-Event-ID'] = this.lastEventId;
      }

      const response = await fetch(`${environment.apiBaseUrl}/stream/events`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE stream failed with status ${response.status}`);
      }

      this.reconnectAttempts = 0;
      this._connectionState.set('connected');

      await this.readStream(response.body);

      if (!this.isStopped) {
        this.scheduleReconnect();
      }
    } catch (error) {
      if (this.isStopped || (error instanceof DOMException && error.name === 'AbortError')) {
        return;
      }
      this.scheduleReconnect();
    }
  }

  private async readStream(body: ReadableStream<Uint8Array>): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let currentEvent = 'message';
    let currentDataLines: string[] = [];

    const dispatchFrame = () => {
      if (currentDataLines.length === 0) {
        currentEvent = 'message';
        return;
      }

      const rawData = currentDataLines.join('\n');
      const eventType = currentEvent;
      currentEvent = 'message';
      currentDataLines = [];

      if (!KNOWN_EVENT_TYPES.has(eventType as SseEvent['type'])) {
        return;
      }

      try {
        const parsed = JSON.parse(rawData) as SseEvent['data'];
        this.eventsSubject.next({ type: eventType as SseEvent['type'], data: parsed } as SseEvent);
      } catch {
        // Ignore malformed JSON payloads on the stream.
      }
    };

    try {
      while (!this.isStopped) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf('\n');
        while (newlineIndex !== -1) {
          const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
          buffer = buffer.slice(newlineIndex + 1);

          if (line === '') {
            dispatchFrame();
          } else if (!line.startsWith(':')) {
            const colonIndex = line.indexOf(':');
            const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
            const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
            const fieldValue = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

            if (field === 'event') {
              currentEvent = fieldValue;
            } else if (field === 'data') {
              currentDataLines.push(fieldValue);
            } else if (field === 'id') {
              this.lastEventId = fieldValue;
            }
          }

          newlineIndex = buffer.indexOf('\n');
        }
      }
      dispatchFrame();
    } finally {
      reader.releaseLock();
    }
  }

  private scheduleReconnect(): void {
    if (this.isStopped) {
      return;
    }

    this._connectionState.set('reconnecting');
    const delayMs = Math.min(
      INITIAL_RECONNECT_DELAY_MS * 2 ** this.reconnectAttempts,
      MAX_RECONNECT_DELAY_MS,
    );
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.openStream();
    }, delayMs);
  }
}
