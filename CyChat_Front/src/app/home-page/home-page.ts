import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';

interface DemoMessage {
  id: string;
  author: string;
  initial: string;
  avatarColor: string;
  time: string;
  text: string;
}

interface DemoChannel {
  id: string;
  name: string;
  description: string;
  onlineCount: number;
  messages: DemoMessage[];
}

const DEMO_CHANNELS: DemoChannel[] = [
  {
    id: 'general',
    name: 'général',
    description: 'Discussions ouvertes',
    onlineCount: 12,
    messages: [
      {
        id: 'g-1',
        author: 'Camille',
        initial: 'C',
        avatarColor: 'var(--avatar-2)',
        time: '14:02',
        text: 'Bienvenue à tous les nouveaux sur le serveur !',
      },
      {
        id: 'g-2',
        author: 'Lucas',
        initial: 'L',
        avatarColor: 'var(--avatar-5)',
        time: '14:04',
        text: 'Merci ! Comment ça va ?',
      },
      {
        id: 'g-3',
        author: 'Nadia',
        initial: 'N',
        avatarColor: 'var(--avatar-4)',
        time: '14:05',
        text: 'Trop bien ce nouveau jeu?',
      },
      {
        id: 'g-4',
        author: 'Lucas',
        initial: 'L',
        avatarColor: 'var(--avatar-5)',
        time: '14:05',
        text: 'Le mode zombie ça déchire !',
      },
    ],
  },
  {
    id: 'secret',
    name: 'secret',
    description: '',
    onlineCount: 7,
    messages: [
      {
        id: 's-1',
        author: '<Anonyme>',
        initial: '?',
        avatarColor: 'var(--avatar-4)',
        time: '14:05',
        text: 'Geoguessr ?',
      },
    ],
  },
];

@Component({
  selector: 'home-page',
  imports: [RouterLink, ThemeSwitcher],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  protected readonly channels = DEMO_CHANNELS;
  protected readonly activeChannelId = signal(DEMO_CHANNELS[0].id);

  protected readonly activeChannel = computed(
    () =>
      this.channels.find((channel) => channel.id === this.activeChannelId()) ?? this.channels[0],
  );

  protected selectChannel(id: string): void {
    this.activeChannelId.set(id);
  }
}
