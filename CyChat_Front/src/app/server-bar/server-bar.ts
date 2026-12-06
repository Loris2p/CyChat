import { Component, input, output } from '@angular/core';
import { Server } from '../core/models/chat.models';
import { getInitials } from '../shared/initials';

@Component({
  selector: 'server-bar',
  templateUrl: './server-bar.html',
  styleUrl: './server-bar.css',
})
export class ServerBar {
  readonly servers = input.required<Server[]>();
  
  readonly activeServerId = input<string | null>(null);

  readonly serverSelected = output<string>();
  readonly addRequested = output<void>();

  protected readonly initials = getInitials;
}