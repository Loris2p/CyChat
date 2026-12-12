import { Component, ElementRef, afterRenderEffect, computed, input, output, signal, viewChild } from '@angular/core';
import { Message, User } from '../core/models/chat.models';
import { MessageItem } from '../message-item/message-item';

export type MessageListState = 'loading' | 'ready' | 'error';

interface Row {
  message: Message;
  author: User | null;
  showHeader: boolean;
  isMe: boolean;
}

const GROUP_WINDOW_MS = 5 * 60 * 1000;
const BOTTOM_THRESHOLD = 48;

function sameGroup(previous: Message, current: Message): boolean {
  if (previous.authorId !== current.authorId) return false;
  const a = new Date(previous.createdAt);
  const b = new Date(current.createdAt);
  return b.getTime() - a.getTime() < GROUP_WINDOW_MS && a.toDateString() === b.toDateString();
}

@Component({
  selector: 'message-list',
  imports: [MessageItem],
  templateUrl: './message-list.html',
  styleUrl: './message-list.css',
})
export class MessageList {
  readonly messages = input.required<Message[]>();
  readonly authors = input<Map<string, User>>(new Map());
  readonly currentUserId = input<string | null>(null);
  readonly state = input<MessageListState>('loading');
  readonly errorMessage = input('');
  readonly hasChannel = input(true);
  readonly canModerate = input(false);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);

  readonly loadMore = output<void>();
  readonly retryRequested = output<void>();
  readonly messageEdited = output<{ id: string; content: string }>();
  readonly messageDeleted = output<string>();

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  private readonly atBottom = signal(true);
  protected readonly hasNewMessages = signal(false);
  private lastSeenId: string | null = null;

  protected readonly rows = computed<Row[]>(() => {
    const authors = this.authors();
    const me = this.currentUserId();
    let previous: Message | null = null;

    return this.messages().map((message): Row => {
      const showHeader = previous === null || !sameGroup(previous, message);
      previous = message;
      return {
        message,
        author: authors.get(message.authorId) ?? null,
        showHeader,
        isMe: message.authorId === me,
      };
    });
  });

  constructor() {
    afterRenderEffect(() => {
      const last = this.messages().at(-1) ?? null;
      const appended = last !== null && last.id !== this.lastSeenId;
      const wasEmpty = this.lastSeenId === null;
      this.lastSeenId = last?.id ?? null;
      if (!appended) return;

      const mine = last.authorId === this.currentUserId();
      if (wasEmpty || mine || this.atBottom()) {
        this.scrollToBottom();
      } else {
        this.hasNewMessages.set(true);
      }
    });
  }

  protected onScroll(): void {
    const el = this.scroller().nativeElement;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD;
    this.atBottom.set(atBottom);
    if (atBottom) this.hasNewMessages.set(false);
  }

  protected jumpToBottom(): void {
    this.scrollToBottom();
  }

  private scrollToBottom(): void {
    const el = this.scroller().nativeElement;
    el.scrollTop = el.scrollHeight;
    this.atBottom.set(true);
    this.hasNewMessages.set(false);
  }
}