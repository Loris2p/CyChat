import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, filter, map, of, switchMap, tap } from 'rxjs';
import { ChatDataService } from '../core/data/chat-data.service';
import { Message, Server, User } from '../core/models/chat.models';
import { ThemeMode, ThemeService } from '../core/theme/theme.service';
import { ServerBar } from '../server-bar/server-bar';
import { ServerDialog } from '../server-dialog/server-dialog';

type LoadState = 'loading' | 'ready' | 'error';

interface ServerContent {
  ok: true;
  channelName: string;
  messages: Message[];
  authors: User[];
}
 
interface ServerFailure {
  ok: false;
  message: string;
}

@Component({
  selector: 'chat-page',
  imports: [DatePipe, ServerBar, ServerDialog],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.css',
})
export class ChatPage {
  private readonly data = inject(ChatDataService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly theme = inject(ThemeService);

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly serverDialog = viewChild.required(ServerDialog);

  protected readonly state = signal<LoadState>('loading');
  protected readonly errorMessage = signal('');

  protected readonly servers = signal<Server[]>([]);
  protected readonly activeServerId = signal<string | null>(null);
  protected readonly activeServer = computed(
    () => this.servers().find((s) => s.id === this.activeServerId()) ?? null,
  );
 
  protected readonly channelName = signal('');
  protected readonly messages = signal<Message[]>([]);
  private readonly authors = signal<Map<string, User>>(new Map());

  protected readonly themeModes: { mode: ThemeMode; label: string }[] = [
    { mode: 'light', label: 'Clair' },
    { mode: 'dark', label: 'Sombre' },
    { mode: 'system', label: 'Système' },
  ];

  constructor() {
    this.data
      .getMyServers()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (servers) => {
          this.servers.set(servers);
          this.activeServerId.set(servers[0]?.id ?? null);
        },
        error: (err: unknown) => this.fail(err),
      });
 
    toObservable(this.activeServerId)
      .pipe(
        filter((id): id is string => id !== null),
        tap(() => {
          this.state.set('loading');
          this.messages.set([]);
          this.channelName.set('');
        }),
        switchMap((serverId) => this.loadServerContent(serverId)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result.ok) {
          this.errorMessage.set(result.message);
          this.state.set('error');
          return;
        }
        this.channelName.set(result.channelName);
        this.authors.set(new Map(result.authors.map((u) => [u.id, u])));
        this.messages.set([...result.messages].reverse());
        this.state.set('ready');
        setTimeout(() => this.scrollToBottom());
      });
  }

  protected onServerSelected(serverId: string): void {
    this.activeServerId.set(serverId);
  }
 
  protected onAddRequested(): void {
    this.serverDialog().open();
  }

  protected onServerAdded(server: Server): void {
    this.servers.update((list) => (list.some((s) => s.id === server.id) ? list : [...list, server]));
    this.activeServerId.set(server.id);
  }

  protected authorName(message: Message): string {
    return this.authors().get(message.authorId)?.pseudo ?? 'inconnu';
  }

  private loadServerContent(serverId: string): Observable<ServerContent | ServerFailure> {
    return this.data.getChannels(serverId).pipe(
      switchMap((channels) => {
        const channel = channels.find((c) => c.name === 'project') ?? channels[0];
        if (!channel) {
          throw new Error('Aucun salon dans ce serveur.');
        }
        return this.data.getMessages(channel.id).pipe(
          switchMap((page) => {
            const authorIds = [...new Set(page.items.map((m) => m.authorId))];
            return this.data.getUsersByIds(authorIds).pipe(
              map(
                (authors): ServerContent => ({
                  ok: true,
                  channelName: channel.name,
                  messages: page.items,
                  authors,
                }),
              ),
            );
          }),
        );
      }),
      catchError((err: unknown) => of<ServerFailure>({ ok: false, message: this.messageOf(err) })),
    );
  }
 
  private fail(err: unknown): void {
    this.errorMessage.set(this.messageOf(err));
    this.state.set('error');
  }
 
  private messageOf(err: unknown): string {
    return err instanceof Error ? err.message : 'Erreur inconnue.';
  }

  private scrollToBottom(): void {
    const element = this.scroller()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}