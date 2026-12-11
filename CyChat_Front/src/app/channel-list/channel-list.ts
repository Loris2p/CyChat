import { Component, input, output } from '@angular/core';
import { Channel, User } from '../core/models/chat.models';
import { UserMenu } from '../user-menu/user-menu';

@Component({
  selector: 'channel-list',
  imports: [UserMenu],
  templateUrl: './channel-list.html',
  styleUrl: './channel-list.css',
})
export class ChannelList {
  readonly serverName = input('');
  readonly channels = input.required<Channel[]>();
  readonly activeChannelId = input<string | null>(null);
  readonly currentUser = input<User | null>(null);
  readonly loading = input(false);
  
  readonly channelSelected = output<string>();
}