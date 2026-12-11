import { Component, computed, input } from '@angular/core';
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
  imports: [Avatar],
  templateUrl: './message-item.html',
  styleUrl: './message-item.css',
})
export class MessageItem {
  readonly message = input.required<Message>();
  readonly author = input<User | null>(null);
  readonly isMe = input(false);
  readonly showHeader = input(true);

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
}