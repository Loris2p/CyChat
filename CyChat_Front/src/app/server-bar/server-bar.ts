import { Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroPlus } from '@ng-icons/heroicons/outline';
import { Server } from '../core/models/chat.models';
import { getInitials } from '../shared/initials';

@Component({
  selector: 'server-bar',
  imports: [NgIcon],
  providers: [provideIcons({ heroPlus })],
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