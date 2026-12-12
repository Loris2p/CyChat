import { Component, computed, DestroyRef, inject, Injector, signal, viewChild, afterNextRender } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ChatDataService } from '../core/data/chat-data.service';
import { ToastService } from '../core/notifications/toast.service';
import { Message, Server, User, Channel, Member, Role } from '../core/models/chat.models';
import { SseEvent, SseService } from '../core/realtime/sse.service';
import { ServerBar } from '../server-bar/server-bar';
import { ServerDialog } from '../server-dialog/server-dialog';
import { InviteDialog } from '../invite-dialog/invite-dialog';
import { ChannelList } from '../channel-list/channel-list';
import { MessageInput } from '../message-input/message-input';
import { MemberList } from '../member-list/member-list';
import { ChatHeader } from '../chat-header/chat-header';
import { MessageList } from '../message-list/message-list';
import { ActivatedRoute, Router } from '@angular/router';

type LoadState = 'loading' | 'ready' | 'error';

interface ChannelsLoaded {
  ok: true;
  channels: Channel[];
}

interface MessagesLoaded {
  ok: true;
  messages: Message[];
  authors: User[];
  nextCursor: string | null;
}

interface Failed {
  ok: false;
  message: string;
}

@Component({
  selector: 'chat-page',
  imports: [
    ServerBar,
    ServerDialog,
    InviteDialog,
    ChannelList,
    MessageInput,
    MemberList,
    ChatHeader,
    MessageList,
  ],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.css',
  host: { '(keydown.escape)': 'closeDrawers(true)' },
})
export class ChatPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly data = inject(ChatDataService);
  private readonly toast = inject(ToastService);
  private readonly sse = inject(SseService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly serverDialog = viewChild.required(ServerDialog);
  private readonly inviteDialog = viewChild.required(InviteDialog);

  protected readonly state = signal<LoadState>('loading');
  protected readonly errorMessage = signal('');

  protected readonly servers = signal<Server[]>([]);
  protected readonly activeServerId = signal<string | null>(null);
  protected readonly activeServer = computed(
    () => this.servers().find((s) => s.id === this.activeServerId()) ?? null,
  );
  protected readonly isAdmin = computed(() => this.activeServer()?.myRole === 'ADMIN');

  protected readonly channels = signal<Channel[]>([]);
  protected readonly activeChannelId = signal<string | null>(null);
  protected readonly channelName = computed(
    () => this.channels().find((c) => c.id === this.activeChannelId())?.name ?? '',
  );
  protected readonly currentUser = signal<User | null>(null);
  protected readonly messages = signal<Message[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loadingMore = signal(false);
  protected readonly authors = signal<Map<string, User>>(new Map());
  protected readonly sending = signal(false);
  protected readonly inputDisabled = computed(
    () => this.state() !== 'ready' || this.activeChannelId() === null,
  );
  protected readonly inputPlaceholder = computed(() => {
    const name = this.channelName();
    return name ? `Envoyer un message dans #${name}` : 'Aucun salon sélectionné';
  });

  protected readonly members = signal<Member[]>([]);
  protected readonly onlineUserIds = signal<string[]>([]);
  protected readonly membersLoading = signal(false);
  protected readonly membersFailed = signal(false);

  constructor() {
    this.data
      .getCurrentUser()
      .pipe(
        tap((user) => this.currentUser.set(user)),
        switchMap(() => this.data.getMyServers()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (servers) => {
          this.servers.set(servers);
          this.activeServerId.set(servers[0]?.id ?? null);
          if (servers.length === 0) this.state.set('ready');
        },
        error: (err: unknown) => this.fail(err),
      });

    toObservable(this.activeServerId)
      .pipe(
        tap(() => {
          this.state.set('loading');
          this.channels.set([]);
          this.activeChannelId.set(null);
          this.messages.set([]);
        }),
        switchMap((serverId) => (serverId === null ? of(null) : this.loadChannels(serverId))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result === null) return;
        if (!result.ok) {
          this.errorMessage.set(result.message);
          this.state.set('error');
          return;
        }
        this.channels.set(result.channels);
        const channel = result.channels.find((c) => c.name === 'project') ?? result.channels[0];
        this.activeChannelId.set(channel?.id ?? null);
        if (!channel) this.state.set('ready');
      });

    toObservable(this.activeChannelId)
      .pipe(
        tap((channelId) => {
          if (channelId !== null) {
            this.state.set('loading');
            this.messages.set([]);
            this.nextCursor.set(null);
          }
        }),
        switchMap((channelId) => (channelId === null ? of(null) : this.loadMessages(channelId))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result === null) return;
        if (!result.ok) {
          this.errorMessage.set(result.message);
          this.state.set('error');
          return;
        }
        this.authors.set(new Map(result.authors.map((u) => [u.id, u])));
        this.messages.set([...result.messages].reverse());
        this.nextCursor.set(result.nextCursor);
        this.state.set('ready');
      });
    
    toObservable(this.activeServerId)
      .pipe(
        tap((serverId) => {
          this.members.set([]);
          this.onlineUserIds.set([]);
          this.membersFailed.set(false);
          this.membersLoading.set(serverId !== null);
        }),
        switchMap((serverId) =>
          serverId === null
            ? of(null)
            : forkJoin({
                members: this.data.getMembers(serverId),
                online: this.data.getOnlineUserIds(serverId),
              }).pipe(catchError(() => of(false as const))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.membersLoading.set(false);
        if (result === null) return;
        if (result === false) {
          this.membersFailed.set(true);
          return;
        }
        this.members.set(result.members);
        this.onlineUserIds.set(result.online);
      });

    this.sse.connect();
    this.destroyRef.onDestroy(() => this.sse.disconnect());
    this.sse.events$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => this.handleSseEvent(event));
    afterNextRender(() => {
      const code = this.route.snapshot.queryParamMap.get('invite');
      if (!code) return;
      void this.router.navigate([], {
        queryParams: { invite: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.serverDialog().open(code);
    });
  }

  protected onServerSelected(serverId: string): void {
    this.activeServerId.set(serverId);
  }

  protected onChannelSelected(channelId: string): void {
    this.activeChannelId.set(channelId);
    this.navOpen.set(false);
  }

  protected onAddRequested(): void {
    this.serverDialog().open();
  }

  protected onInviteRequested(): void {
    const server = this.activeServer();
    if (server) {
      this.inviteDialog().open(server);
    }
  }

  protected onServerAdded(server: Server): void {
    this.servers.update((list) =>
      list.some((s) => s.id === server.id) ? list : [...list, server],
    );
    this.activeServerId.set(server.id);
  }

  protected onMessageSent(content: string): void {
    const channelId = this.activeChannelId();
    if (!channelId || this.sending()) return;

    this.sending.set(true);
    this.data
      .sendMessage(channelId, content)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (message) => {
          this.sending.set(false);
          if (this.activeChannelId() !== message.channelId) return;

          const me = this.currentUser();
          if (me && !this.authors().has(me.id)) {
            this.authors.update((map) => new Map(map).set(me.id, me));
          }
          this.messages.update((list) =>
            list.some((m) => m.id === message.id) ? list : [...list, message],
          );
        },
        error: (err: unknown) => {
          this.sending.set(false);
          this.notifyError(err);
        },
      });
  }

  protected onLoadMoreMessages(): void {
    const channelId = this.activeChannelId();
    const cursor = this.nextCursor();
    if (!channelId || !cursor || this.loadingMore()) return;

    this.loadingMore.set(true);
    this.loadMessages(channelId, cursor)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        this.loadingMore.set(false);
        if (!result.ok || this.activeChannelId() !== channelId) return;

        this.authors.update((existing) => {
          const next = new Map(existing);
          for (const u of result.authors) next.set(u.id, u);
          return next;
        });
        const older = [...result.messages].reverse();
        this.messages.update((list) => [...older, ...list]);
        this.nextCursor.set(result.nextCursor);
      });
  }

  protected onMessageEdited(event: { id: string; content: string }): void {
    this.data
      .updateMessage(event.id, event.content)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.messages.update((list) =>
            list.map((m) => (m.id === updated.id ? updated : m)),
          );
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onMessageDeleted(messageId: string): void {
    this.data
      .deleteMessage(messageId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.messages.update((list) => list.filter((m) => m.id !== messageId));
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onChannelCreate(name: string): void {
    const serverId = this.activeServerId();
    if (!serverId) return;

    this.data
      .createChannel(serverId, name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (channel) => {
          this.channels.update((list) => [...list, channel]);
          this.activeChannelId.set(channel.id);
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onActiveChannelRename(name: string): void {
    const channelId = this.activeChannelId();
    if (!channelId) return;

    this.data
      .renameChannel(channelId, name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.channels.update((list) =>
            list.map((c) => (c.id === updated.id ? updated : c)),
          );
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onActiveChannelDelete(): void {
    const channelId = this.activeChannelId();
    if (!channelId) return;

    this.data
      .deleteChannel(channelId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const remaining = this.channels().filter((c) => c.id !== channelId);
          this.channels.set(remaining);
          this.activeChannelId.set(remaining[0]?.id ?? null);
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onLeaveServer(): void {
    const serverId = this.activeServerId();
    if (!serverId) return;

    this.data
      .leaveServer(serverId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const remaining = this.servers().filter((s) => s.id !== serverId);
          this.servers.set(remaining);
          this.activeServerId.set(remaining[0]?.id ?? null);
          if (remaining.length === 0) {
            this.state.set('ready');
          }
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onRetry(): void {
    const channelId = this.activeChannelId();
    if (channelId) {
      this.activeChannelId.set(null);
      this.activeChannelId.set(channelId);
      return;
    }
    const serverId = this.activeServerId();
    if (serverId) {
      this.activeServerId.set(null);
      this.activeServerId.set(serverId);
    }
  }

  protected onProfileUpdated(user: User): void {
    this.currentUser.set(user);
    this.authors.update((map) => new Map(map).set(user.id, user));
    this.members.update((list) =>
      list.map((m) => (m.user.id === user.id ? { ...m, user } : m)),
    );
  }

  protected onMemberRoleChange(event: { userId: string; role: Role }): void {
    const serverId = this.activeServerId();
    if (!serverId) return;

    this.data
      .updateMemberRole(serverId, event.userId, event.role)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.members.update((list) =>
            list.map((m) => (m.user.id === updated.user.id ? updated : m)),
          );
          this.toast.success(
            updated.role === 'ADMIN'
              ? `${updated.user.pseudo} est maintenant administrateur.`
              : `${updated.user.pseudo} est maintenant membre.`,
          );
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  protected onMemberRemove(userId: string): void {
    const serverId = this.activeServerId();
    if (!serverId) return;

    const target = this.members().find((m) => m.user.id === userId);
    const label = target ? target.user.pseudo : 'ce membre';
    if (typeof confirm === 'function' && !confirm(`Exclure ${label} du serveur ?`)) {
      return;
    }

    this.data
      .removeMember(serverId, userId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.members.update((list) => list.filter((m) => m.user.id !== userId));
          this.onlineUserIds.update((ids) => ids.filter((id) => id !== userId));
          this.toast.success(`${label} a été exclu du serveur.`);
        },
        error: (err: unknown) => this.notifyError(err),
      });
  }

  private loadChannels(serverId: string): Observable<ChannelsLoaded | Failed> {
    return this.data.getChannels(serverId).pipe(
      map((channels): ChannelsLoaded => ({ ok: true, channels })),
      catchError((err: unknown) => of<Failed>({ ok: false, message: this.messageOf(err) })),
    );
  }

  private loadMessages(channelId: string, before?: string | null): Observable<MessagesLoaded | Failed> {
    return this.data.getMessages(channelId, before).pipe(
      switchMap((page) => {
        const authorIds = [...new Set(page.items.map((m) => m.authorId))];
        return this.data
          .getUsersByIds(authorIds)
          .pipe(
            map(
              (authors): MessagesLoaded => ({
                ok: true,
                messages: page.items,
                authors,
                nextCursor: page.nextCursor ?? null,
              }),
            ),
          );
      }),
      catchError((err: unknown) => of<Failed>({ ok: false, message: this.messageOf(err) })),
    );
  }

  private handleSseEvent(event: SseEvent): void {
    switch (event.type) {
      case 'message.created': {
        const message = event.data;
        if (message.channelId !== this.activeChannelId()) return;

        this.messages.update((list) =>
          list.some((m) => m.id === message.id) ? list : [...list, message],
        );
        this.ensureAuthorLoaded(message.authorId);
        break;
      }
      case 'message.updated': {
        const updated = event.data;
        if (updated.channelId !== this.activeChannelId()) return;

        this.messages.update((list) =>
          list.map((m) => (m.id === updated.id ? updated : m)),
        );
        break;
      }
      case 'message.deleted': {
        const deleted = event.data;
        if (deleted.channelId !== this.activeChannelId()) return;

        this.messages.update((list) => list.filter((m) => m.id !== deleted.id));
        break;
      }
      case 'presence.updated': {
        if (this.activeServerId() === null) return;
        const { userId, online } = event.data;
        this.onlineUserIds.update((ids) => {
          if (online) {
            return ids.includes(userId) ? ids : [...ids, userId];
          }
          return ids.filter((id) => id !== userId);
        });
        break;
      }
      case 'member.joined':
      case 'member.left':
      case 'member.role_changed':
        this.onMembershipEvent(event.data.userId);
        break;
    }
  }

  private onMembershipEvent(userId: string): void {
    if (userId === this.currentUser()?.id) this.refreshServers();
    this.refreshMembers();
  }

  private refreshMembers(): void {
    const serverId = this.activeServerId();
    if (serverId === null) return;
    forkJoin({
      members: this.data.getMembers(serverId),
      online: this.data.getOnlineUserIds(serverId).pipe(catchError(() => of([] as string[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ members, online }) => {
          if (this.activeServerId() !== serverId) return;
          this.members.set(members);
          this.onlineUserIds.set(online);
        },
        error: () => {},
      });
  }

  private refreshServers(): void {
    this.data
      .getMyServers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (servers) => {
          this.servers.set(servers);
          const active = this.activeServerId();
          if (active !== null && !servers.some((s) => s.id === active)) {
            this.activeServerId.set(servers[0]?.id ?? null);
          }
        },
        error: () => {},
      });
  }

  private ensureAuthorLoaded(authorId: string): void {
    if (this.authors().has(authorId)) return;

    const member = this.members().find((m) => m.user.id === authorId);
    if (member) {
      this.authors.update((map) => new Map(map).set(authorId, member.user));
      return;
    }

    this.data
      .getUsersByIds([authorId])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (users) => {
          if (users.length === 0) return;
          this.authors.update((existing) => {
            const next = new Map(existing);
            for (const u of users) next.set(u.id, u);
            return next;
          });
        },
        error: () => {
          // Non-blocking: message still renders with fallback author display.
        },
      });
  }

  private notifyError(err: unknown): void {
    this.toast.error(this.messageOf(err));
  }

  private fail(err: unknown): void {
    this.errorMessage.set(this.messageOf(err));
    this.state.set('error');
  }

  private messageOf(err: unknown): string {
    return err instanceof Error ? err.message : 'Erreur inconnue.';
  }

    private readonly injector = inject(Injector);
  private readonly header = viewChild.required(ChatHeader);

  protected readonly navOpen = signal(false);
  protected readonly membersOpen = signal(false);

  protected toggleNav(): void {
    const open = !this.navOpen();
    this.navOpen.set(open);
    this.membersOpen.set(false);
    if (open) this.focusFirstIn('nav-drawer');
  }

  protected toggleMembers(): void {
    this.membersOpen.update((open) => !open);
    this.navOpen.set(false);
  }

  protected closeDrawers(restoreFocus = false): void {
    const nav = this.navOpen();
    const members = this.membersOpen();
    if (!nav && !members) return;
    this.navOpen.set(false);
    this.membersOpen.set(false);
    if (restoreFocus) {
      if (nav) this.header().focusNavButton();
      else this.header().focusMembersButton();
    }
  }

  private focusFirstIn(id: string): void {
    afterNextRender(
      () => document.getElementById(id)?.querySelector<HTMLElement>('button')?.focus(),
      { injector: this.injector },
    );
  }
}
