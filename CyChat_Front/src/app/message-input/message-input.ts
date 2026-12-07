import { Component } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {heroPaperAirplane} from '@ng-icons/heroicons/outline'
@Component({
  imports: [NgIcon],
  viewProviders: [provideIcons({ heroPaperAirplane })],
  selector: 'app-message-input',
  styleUrl: './message-input.css',
  templateUrl: './message-input.html',
})
export class MessageInput {}
