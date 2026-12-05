import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map, switchMap, tap } from 'rxjs';
import { ChatDataService } from '../core/data/chat-data.service';
import { Message, User } from '../core/models/chat.models';
import { ThemeMode, ThemeService } from '../core/theme/theme.service';

type LoadState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'chat-page',
  imports: [DatePipe],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.css',
})
export class ChatPage {
  private readonly data = inject(ChatDataService);
  protected readonly theme = inject(ThemeService);

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly state = signal<LoadState>('loading');
  protected readonly errorMessage = signal('');
  protected readonly serverCount = signal(0);
  protected readonly serverName = signal('');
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
      .pipe(
        tap((servers) => this.serverCount.set(servers.length)),
        switchMap((servers) => {
          const server = servers[0];
          if (!server) throw new Error('Aucun serveur.');
          this.serverName.set(server.name);
          return this.data.getChannels(server.id);
        }),
        switchMap((channels) => {
          const channel = channels.find((c) => c.name === 'project') ?? channels[0];
          if (!channel) throw new Error('Aucun salon.');
          this.channelName.set(channel.name);
          return this.data.getMessages(channel.id);
        }),
        switchMap((page) => {
          const authorIds = [...new Set(page.items.map((m) => m.authorId))];
          return this.data.getUsersByIds(authorIds).pipe(map((users) => ({ page, users })));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe({
        next: ({ page, users }) => {
          this.authors.set(new Map(users.map((u) => [u.id, u])));
          this.messages.set([...page.items].reverse());
          this.state.set('ready');
          setTimeout(() => this.scrollToBottom());
        },
        error: (err: unknown) => {
          this.errorMessage.set(err instanceof Error ? err.message : 'Erreur inconnue.');
          this.state.set('error');
        },
      });
  }

  protected authorName(message: Message): string {
    return this.authors().get(message.authorId)?.pseudo ?? 'inconnu';
  }

  private scrollToBottom(): void {
    const element = this.scroller()?.nativeElement;
    if (element) element.scrollTop = element.scrollHeight;
  }
}