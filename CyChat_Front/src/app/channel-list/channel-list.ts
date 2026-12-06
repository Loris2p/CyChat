import { Component, input, output } from '@angular/core';
import { Channel, User } from '../core/models/chat.models';

@Component({
  selector: 'channel-list',
  imports: [],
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