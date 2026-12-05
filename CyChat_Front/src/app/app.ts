import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/theme/theme.service';
import { ChatPage } from './chat-page/chat-page';

@Component({
  imports: [RouterOutlet, ChatPage],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('CyChat_Front');
  protected readonly theme = inject(ThemeService);
  protected readonly colors = [
    'color-bg', 'color-surface', 'color-surface-raised', 'color-text',
    'color-text-muted', 'color-border', 'color-accent', 'color-danger',
  ];
}
