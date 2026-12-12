import { Component, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowRightOnRectangle, heroPlus, heroUserPlus } from '@ng-icons/heroicons/outline';
import { Channel, User } from '../core/models/chat.models';
import { UserMenu } from '../user-menu/user-menu';

@Component({
  selector: 'channel-list',
  imports: [UserMenu, NgIcon],
  providers: [provideIcons({ heroArrowRightOnRectangle, heroPlus, heroUserPlus })],
  templateUrl: './channel-list.html',
  styleUrl: './channel-list.css',
})
export class ChannelList {
  readonly serverName = input('');
  readonly channels = input.required<Channel[]>();
  readonly activeChannelId = input<string | null>(null);
  readonly currentUser = input<User | null>(null);
  readonly loading = input(false);
  readonly isAdmin = input(false);

  readonly channelSelected = output<string>();
  readonly leaveServerRequested = output<void>();
  readonly inviteRequested = output<void>();
  readonly channelCreateRequested = output<string>();
  readonly profileUpdated = output<User>();

  protected readonly creating = signal(false);
  protected readonly newChannelName = signal('');

  protected openCreate(): void {
    this.creating.set(true);
    this.newChannelName.set('');
  }

  protected submitCreate(event: Event): void {
    event.preventDefault();
    const trimmed = this.newChannelName().trim();
    if (!trimmed) {
      this.creating.set(false);
      return;
    }
    this.channelCreateRequested.emit(trimmed);
    this.creating.set(false);
    this.newChannelName.set('');
  }

  protected onNewChannelInput(event: Event): void {
    this.newChannelName.set((event.target as HTMLInputElement).value);
  }
}