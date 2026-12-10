import { Component, computed, input, signal } from '@angular/core';
import { User } from '../core/models/chat.models';
import { getInitials } from '../shared/initials';

const COLOR_COUNT = 6;

function colorIndex(id: string): number {
  let hash = 0;
  for (const char of id) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % COLOR_COUNT;
}

@Component({
  selector: 'app-avatar',
  templateUrl: './avatar.html',
  styleUrl: './avatar.css',
  host: {
    '[style.--avatar-size]': 'size() + "px"',
    '[style.background-color]': 'color()',
  },
})
export class Avatar {
  readonly user = input.required<User>();
  readonly size = input(32);
  
  protected readonly failedUrl = signal<string | null>(null);

  protected readonly showImage = computed(() => {
    const url = this.user().avatarUrl;
    return !!url && url !== this.failedUrl();
  });

  protected readonly initial = computed(() => getInitials(this.user().pseudo, 1));

  protected readonly color = computed(() => `var(--avatar-${colorIndex(this.user().id) + 1})`);
}