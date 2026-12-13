import { Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroPencilSquare, heroTrash } from '@ng-icons/heroicons/outline';
import { isKlipyGifUrl } from '../core/gifs/klipy.service';
import { Message, User } from '../core/models/chat.models';
import { Avatar } from '../avatar/avatar';

const TIME_ONLY = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const DATE_AND_TIME = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const FULL = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short' });

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString()
    ? TIME_ONLY.format(date)
    : DATE_AND_TIME.format(date);
}

@Component({
  selector: 'message-item',
  imports: [Avatar, NgIcon],
  providers: [provideIcons({ heroPencilSquare, heroTrash })],
  templateUrl: './message-item.html',
  styleUrl: './message-item.css',
})
export class MessageItem {
  readonly message = input.required<Message>();
  readonly author = input<User | null>(null);
  readonly isMe = input(false);
  readonly canDelete = input(false);
  readonly showHeader = input(true);

  readonly edited = output<{ id: string; content: string }>();
  readonly deleted = output<string>();

  protected readonly editing = signal(false);
  protected readonly draft = signal('');

  protected readonly pseudo = computed(() => this.author()?.pseudo ?? 'Utilisateur inconnu');

  protected readonly displayAuthor = computed<User>(
    () =>
      this.author() ?? {
        id: this.message().authorId,
        pseudo: this.pseudo(),
        createdAt: this.message().createdAt,
      },
  );

  protected readonly time = computed(() => formatTime(this.message().createdAt));
  protected readonly shortTime = computed(() => TIME_ONLY.format(new Date(this.message().createdAt)));
  protected readonly fullTime = computed(() => FULL.format(new Date(this.message().createdAt)));
  protected readonly gifUrl = computed(() => {
    const content = this.message().content.trim();
    return isKlipyGifUrl(content) ? content : null;
  });
  protected readonly canEdit = computed(() => this.isMe() && !this.gifUrl());

  protected startEdit(): void {
    this.draft.set(this.message().content);
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.draft.set('');
  }

  protected onDraftInput(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  protected onEditKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.saveEdit();
    }
  }

  protected saveEdit(): void {
    const trimmed = this.draft().trim();
    if (!trimmed || trimmed === this.message().content) {
      this.cancelEdit();
      return;
    }
    this.edited.emit({ id: this.message().id, content: trimmed });
    this.editing.set(false);
  }

  protected onDelete(): void {
    this.deleted.emit(this.message().id);
  }
}