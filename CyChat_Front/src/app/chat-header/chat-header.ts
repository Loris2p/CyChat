import { Component, input } from '@angular/core';

@Component({
  selector: 'chat-header',
  templateUrl: './chat-header.html',
  styleUrl: './chat-header.css',
})
export class ChatHeader {
  readonly channelName = input('');
  readonly serverName = input('');
}