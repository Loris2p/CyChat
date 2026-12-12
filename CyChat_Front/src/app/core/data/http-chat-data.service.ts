import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Channel, InviteCode, Member, Message, MessagePage, Role, Server, User } from '../models/chat.models';
import { ApiError } from './api-error';
import { ChatDataService } from './chat-data.service';

interface PresenceResponse {
  serverId: string;
  onlineUserIds: string[];
}

interface ProblemDetail {
  title?: unknown;
  detail?: unknown;
}

const MAX_USER_IDS_PER_REQUEST = 50;

@Injectable()
export class HttpChatDataService extends ChatDataService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getCurrentUser(): Observable<User> {
    return this.handle(this.http.get<User>(`${this.baseUrl}/users/me`));
  }

  getMyServers(): Observable<Server[]> {
    return this.handle(this.http.get<Server[]>(`${this.baseUrl}/servers`));
  }

  getChannels(serverId: string): Observable<Channel[]> {
    return this.handle(
      this.http.get<Channel[]>(`${this.baseUrl}/servers/${encodeURIComponent(serverId)}/channels`),
    );
  }

  getMembers(serverId: string): Observable<Member[]> {
    return this.handle(
      this.http.get<Member[]>(`${this.baseUrl}/servers/${encodeURIComponent(serverId)}/members`),
    );
  }

  getMessages(channelId: string, before?: string | null, limit?: number): Observable<MessagePage> {
    let params = new HttpParams();
    if (before) {
      params = params.set('before', before);
    }
    if (limit !== undefined) {
      params = params.set('limit', String(limit));
    }

    return this.handle(
      this.http.get<MessagePage>(
        `${this.baseUrl}/channels/${encodeURIComponent(channelId)}/messages`,
        { params },
      ),
    );
  }

  getUsersByIds(ids: string[]): Observable<User[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return of([]);
    }

    const batches: Observable<User[]>[] = [];
    for (let i = 0; i < unique.length; i += MAX_USER_IDS_PER_REQUEST) {
      const chunk = unique.slice(i, i + MAX_USER_IDS_PER_REQUEST);
      const params = new HttpParams().set('ids', chunk.join(','));
      batches.push(this.http.get<User[]>(`${this.baseUrl}/users`, { params }));
    }

    const request$ =
      batches.length === 1
        ? batches[0]
        : forkJoin(batches).pipe(map((results) => results.flat()));

    return this.handle(request$);
  }

  getOnlineUserIds(serverId: string): Observable<string[]> {
    return this.handle(
      this.http
        .get<PresenceResponse>(
          `${this.baseUrl}/presence/servers/${encodeURIComponent(serverId)}`,
        )
        .pipe(map((res) => res.onlineUserIds)),
    );
  }

  createServer(name: string): Observable<Server> {
    return this.handle(this.http.post<Server>(`${this.baseUrl}/servers`, { name }));
  }

  joinServer(inviteCode: string): Observable<Server> {
    return this.handle(this.http.post<Server>(`${this.baseUrl}/servers/join`, { inviteCode }));
  }

  getServerInvite(serverId: string): Observable<InviteCode> {
    return this.handle(
      this.http.get<InviteCode>(`${this.baseUrl}/servers/${encodeURIComponent(serverId)}/invite`),
    );
  }

  regenerateServerInvite(serverId: string): Observable<InviteCode> {
    return this.handle(
      this.http.post<InviteCode>(
        `${this.baseUrl}/servers/${encodeURIComponent(serverId)}/invite`,
        {},
      ),
    );
  }

  sendMessage(channelId: string, content: string): Observable<Message> {
    return this.handle(
      this.http.post<Message>(
        `${this.baseUrl}/channels/${encodeURIComponent(channelId)}/messages`,
        { content },
      ),
    );
  }

  updateMessage(messageId: string, content: string): Observable<Message> {
    return this.handle(
      this.http.patch<Message>(
        `${this.baseUrl}/messages/${encodeURIComponent(messageId)}`,
        { content },
      ),
    );
  }

  deleteMessage(messageId: string): Observable<void> {
    return this.handle(
      this.http.delete<void>(`${this.baseUrl}/messages/${encodeURIComponent(messageId)}`),
    );
  }

  createChannel(serverId: string, name: string): Observable<Channel> {
    return this.handle(
      this.http.post<Channel>(
        `${this.baseUrl}/servers/${encodeURIComponent(serverId)}/channels`,
        { name },
      ),
    );
  }

  renameChannel(channelId: string, name: string): Observable<Channel> {
    return this.handle(
      this.http.patch<Channel>(
        `${this.baseUrl}/channels/${encodeURIComponent(channelId)}`,
        { name },
      ),
    );
  }

  deleteChannel(channelId: string): Observable<void> {
    return this.handle(
      this.http.delete<void>(`${this.baseUrl}/channels/${encodeURIComponent(channelId)}`),
    );
  }

  leaveServer(serverId: string): Observable<void> {
    return this.handle(
      this.http.post<void>(
        `${this.baseUrl}/servers/${encodeURIComponent(serverId)}/leave`,
        {},
      ),
    );
  }

  updateProfile(payload: { pseudo?: string; avatarUrl?: string | null }): Observable<User> {
    return this.handle(this.http.patch<User>(`${this.baseUrl}/users/me`, payload));
  }

  updateMemberRole(serverId: string, userId: string, role: Role): Observable<Member> {
    return this.handle(
      this.http.patch<Member>(
        `${this.baseUrl}/servers/${encodeURIComponent(serverId)}/members/${encodeURIComponent(userId)}`,
        { role },
      ),
    );
  }

  removeMember(serverId: string, userId: string): Observable<void> {
    return this.handle(
      this.http.delete<void>(
        `${this.baseUrl}/servers/${encodeURIComponent(serverId)}/members/${encodeURIComponent(userId)}`,
      ),
    );
  }

  private handle<T>(source$: Observable<T>): Observable<T> {
    return source$.pipe(catchError((err: unknown) => throwError(() => this.toApiError(err))));
  }

  private toApiError(err: unknown): ApiError {
    if (err instanceof ApiError) {
      return err;
    }

    if (err instanceof HttpErrorResponse) {
      const problem =
        typeof err.error === 'object' && err.error !== null
          ? (err.error as ProblemDetail)
          : null;

      if (typeof problem?.detail === 'string' && problem.detail.trim()) {
        return new ApiError(err.status, problem.detail);
      }
      if (typeof problem?.title === 'string' && problem.title.trim()) {
        return new ApiError(err.status, problem.title);
      }
      if (err.status === 0) {
        return new ApiError(0, 'Impossible de joindre le serveur.');
      }
      return new ApiError(err.status, `Erreur serveur (${err.status}).`);
    }

    return new ApiError(0, 'Erreur inconnue.');
  }
}
