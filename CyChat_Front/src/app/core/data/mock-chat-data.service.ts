import { Injectable } from '@angular/core';
import { Observable, defer, map, timer } from 'rxjs';
import { Channel, InviteCode, Member, Message, MessagePage, Role, Server, User } from '../models/chat.models';
import { ApiError } from './api-error';
import { ChatDataService } from './chat-data.service';
import { CHANNELS, CURRENT_USER, JOINABLE_SERVERS, MEMBERSHIPS, MESSAGES, ONLINE_USER_IDS, SERVERS, USERS } from './mock-data';

export const MOCK_LATENCY_MS = 300;

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const MAX_USER_IDS = 50;
const MAX_SERVER_NAME = 50;
const MAX_MESSAGE_LENGTH = 2000;

@Injectable()
export class MockChatDataService extends ChatDataService {
  private readonly inviteCodes = new Map<string, string>();

  getCurrentUser(): Observable<User> {
    return this.respond(() => CURRENT_USER);
  }

  getMyServers(): Observable<Server[]> {
    return this.respond(() => SERVERS);
  }

  getChannels(serverId: string): Observable<Channel[]> {
    return this.respond(() => {
      this.requireServer(serverId);
      return CHANNELS.filter((c) => c.serverId === serverId);
    });
  }

  getMembers(serverId: string): Observable<Member[]> {
    return this.respond(() => {
      this.requireServer(serverId);
      return (MEMBERSHIPS[serverId] ?? []).flatMap((m) => {
        const user = USERS.find((u) => u.id === m.userId);
        return user ? [{ user, role: m.role, joinedAt: m.joinedAt }] : [];
      });
    });
  }

  getMessages(channelId: string, before?: string | null, limit = DEFAULT_PAGE_SIZE): Observable<MessagePage> {
    return this.respond(() => {
      if (!CHANNELS.some((c) => c.id === channelId)) {
        throw new ApiError(404, `Salon introuvable : ${channelId}`);
      }
      if (limit < 1 || limit > MAX_PAGE_SIZE) {
        throw new ApiError(400, `limit doit être compris entre 1 et ${MAX_PAGE_SIZE}`);
      }

      const all: Message[] = MESSAGES.filter((m) => m.channelId === channelId).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );

      let start = 0;
      if (before) {
        const index = all.findIndex((m) => m.id === before);
        if (index === -1) {
          throw new ApiError(400, 'Curseur invalide');
        }
        start = index + 1;
      }

      const items = all.slice(start, start + limit);
      const hasMore = start + limit < all.length;
      return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
    });
  }

  getUsersByIds(ids: string[]): Observable<User[]> {
    return this.respond(() => {
      if (ids.length > MAX_USER_IDS) {
        throw new ApiError(400, `${MAX_USER_IDS} identifiants au maximum`);
      }
      return USERS.filter((u) => ids.includes(u.id));
    });
  }

  getOnlineUserIds(serverId: string): Observable<string[]> {
    return this.respond(() => {
      this.requireServer(serverId);
      return ONLINE_USER_IDS[serverId] ?? [];
    });
  }

    createServer(name: string): Observable<Server> {
    return this.respond(() => {
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > MAX_SERVER_NAME) {
        throw new ApiError(400, `Le nom est obligatoire (${MAX_SERVER_NAME} caractères au maximum).`);
      }
      const now = new Date().toISOString();
      const server: Server = { id: crypto.randomUUID(), name: trimmed, myRole: 'ADMIN', createdAt: now };
      SERVERS.push(server);
      CHANNELS.push({ id: crypto.randomUUID(), serverId: server.id, name: 'general', createdAt: now });
      MEMBERSHIPS[server.id] = [{ userId: CURRENT_USER.id, role: 'ADMIN', joinedAt: now }];
      ONLINE_USER_IDS[server.id] = [CURRENT_USER.id];
      return server;
    });
  }

  joinServer(inviteCode: string): Observable<Server> {
    return this.respond(() => {
      const code = inviteCode.trim().toUpperCase();
      const joinable = JOINABLE_SERVERS.find((j) => j.code === code);
      if (!joinable) {
        throw new ApiError(404, "Code d'invitation invalide.");
      }
      const existing = SERVERS.find((s) => s.id === joinable.server.id);
      if (existing) {
        return existing;
      }
      SERVERS.push({ ...joinable.server });
      CHANNELS.push(...joinable.channels);
      MEMBERSHIPS[joinable.server.id] = [...joinable.memberships];
      ONLINE_USER_IDS[joinable.server.id] = [...joinable.onlineUserIds];
      return joinable.server;
    });
  }

  getServerInvite(serverId: string): Observable<InviteCode> {
    return this.respond(() => {
      this.requireServer(serverId);
      let code = this.inviteCodes.get(serverId);
      if (!code) {
        code = this.randomInviteCode();
        this.inviteCodes.set(serverId, code);
      }
      return { code };
    });
  }

  regenerateServerInvite(serverId: string): Observable<InviteCode> {
    return this.respond(() => {
      const server = SERVERS.find((s) => s.id === serverId);
      if (!server) {
        throw new ApiError(404, `Serveur introuvable : ${serverId}`);
      }
      if (server.myRole !== 'ADMIN') {
        throw new ApiError(403, 'Seul un administrateur peut régénérer le code.');
      }
      const code = this.randomInviteCode();
      this.inviteCodes.set(serverId, code);
      return { code };
    });
  }

  private randomInviteCode(): string {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
  }

  sendMessage(channelId: string, content: string): Observable<Message> {
    return this.respond(() => {
      if (!CHANNELS.some((c) => c.id === channelId)) {
        throw new ApiError(404, `Salon introuvable : ${channelId}`);
      }
      const trimmed = content.trim();
      if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) {
        throw new ApiError(
          400,
          `Le message est obligatoire (${MAX_MESSAGE_LENGTH} caractères au maximum).`,
        );
      }
      const message: Message = {
        id: crypto.randomUUID(),
        channelId,
        authorId: CURRENT_USER.id,
        content: trimmed,
        createdAt: new Date().toISOString(),
      };
      MESSAGES.push(message);
      return message;
    });
  }

  updateMessage(messageId: string, content: string): Observable<Message> {
    return this.respond(() => {
      const msg = MESSAGES.find((m) => m.id === messageId);
      if (!msg) {
        throw new ApiError(404, `Message introuvable : ${messageId}`);
      }
      if (msg.authorId !== CURRENT_USER.id) {
        throw new ApiError(403, 'Vous ne pouvez modifier que vos propres messages.');
      }
      const trimmed = content.trim();
      if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH) {
        throw new ApiError(
          400,
          `Le message est obligatoire (${MAX_MESSAGE_LENGTH} caractères au maximum).`,
        );
      }
      msg.content = trimmed;
      return msg;
    });
  }

  deleteMessage(messageId: string): Observable<void> {
    return this.respond(() => {
      const idx = MESSAGES.findIndex((m) => m.id === messageId);
      if (idx === -1) {
        throw new ApiError(404, `Message introuvable : ${messageId}`);
      }
      MESSAGES.splice(idx, 1);
    });
  }

  createChannel(serverId: string, name: string): Observable<Channel> {
    return this.respond(() => {
      this.requireServer(serverId);
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > MAX_SERVER_NAME) {
        throw new ApiError(400, `Le nom est obligatoire (${MAX_SERVER_NAME} caractères au maximum).`);
      }
      const channel: Channel = {
        id: crypto.randomUUID(),
        serverId,
        name: trimmed,
        createdAt: new Date().toISOString(),
      };
      CHANNELS.push(channel);
      return channel;
    });
  }

  renameChannel(channelId: string, name: string): Observable<Channel> {
    return this.respond(() => {
      const channel = CHANNELS.find((c) => c.id === channelId);
      if (!channel) {
        throw new ApiError(404, `Salon introuvable : ${channelId}`);
      }
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > MAX_SERVER_NAME) {
        throw new ApiError(400, `Le nom est obligatoire (${MAX_SERVER_NAME} caractères au maximum).`);
      }
      channel.name = trimmed;
      return channel;
    });
  }

  deleteChannel(channelId: string): Observable<void> {
    return this.respond(() => {
      const idx = CHANNELS.findIndex((c) => c.id === channelId);
      if (idx === -1) {
        throw new ApiError(404, `Salon introuvable : ${channelId}`);
      }
      CHANNELS.splice(idx, 1);
    });
  }

  leaveServer(serverId: string): Observable<void> {
    return this.respond(() => {
      const idx = SERVERS.findIndex((s) => s.id === serverId);
      if (idx === -1) {
        throw new ApiError(404, `Serveur introuvable : ${serverId}`);
      }
      SERVERS.splice(idx, 1);
    });
  }

  updateProfile(payload: { pseudo?: string; avatarUrl?: string | null }): Observable<User> {
    return this.respond(() => {
      if (payload.pseudo !== undefined) {
        const trimmed = payload.pseudo.trim();
        if (trimmed.length < 3 || trimmed.length > 32) {
          throw new ApiError(400, 'Le pseudo doit contenir entre 3 et 32 caractères.');
        }
        CURRENT_USER.pseudo = trimmed;
      }
      if (payload.avatarUrl !== undefined) {
        CURRENT_USER.avatarUrl = payload.avatarUrl;
      }
      return CURRENT_USER;
    });
  }

  updateMemberRole(serverId: string, userId: string, role: Role): Observable<Member> {
    return this.respond(() => {
      this.requireServer(serverId);
      const memberships = MEMBERSHIPS[serverId] ?? [];
      const target = memberships.find((m) => m.userId === userId);
      const user = USERS.find((u) => u.id === userId);
      if (!target || !user) {
        throw new ApiError(404, 'Membre introuvable.');
      }
      if (
        target.role === 'ADMIN' &&
        role !== 'ADMIN' &&
        memberships.filter((m) => m.role === 'ADMIN').length <= 1
      ) {
        throw new ApiError(409, 'Impossible de rétrograder le dernier administrateur.');
      }
      target.role = role;
      return { user, role: target.role, joinedAt: target.joinedAt };
    });
  }

  removeMember(serverId: string, userId: string): Observable<void> {
    return this.respond(() => {
      this.requireServer(serverId);
      const memberships = MEMBERSHIPS[serverId] ?? [];
      const index = memberships.findIndex((m) => m.userId === userId);
      if (index === -1) {
        throw new ApiError(404, 'Membre introuvable.');
      }
      if (
        memberships[index].role === 'ADMIN' &&
        memberships.filter((m) => m.role === 'ADMIN').length <= 1
      ) {
        throw new ApiError(409, "Impossible d'exclure le dernier administrateur.");
      }
      memberships.splice(index, 1);
    });
  }

  private requireServer(serverId: string): void {
    if (!SERVERS.some((s) => s.id === serverId)) {
      throw new ApiError(404, `Serveur introuvable : ${serverId}`);
    }
  }

  private respond<T>(produce: () => T): Observable<T> {
    return defer(() => timer(MOCK_LATENCY_MS).pipe(map(() => structuredClone(produce()))));
  }
}