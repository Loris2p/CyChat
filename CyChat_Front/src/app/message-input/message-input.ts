import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroGif, heroPaperAirplane } from '@ng-icons/heroicons/outline';
import { GifPicker } from '../gif-picker/gif-picker';

@Component({
  imports: [NgIcon, GifPicker],
  viewProviders: [provideIcons({ heroGif, heroPaperAirplane })],
  selector: 'app-message-input',
  styleUrl: './message-input.css',
  templateUrl: './message-input.html',
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class MessageInput {
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly placeholder = input('...');
  readonly disabled = input(false);
  readonly messageSent = output<string>();

  protected readonly content = signal('');
  protected readonly gifPickerOpen = signal(false);
  protected readonly canSend = computed(() => {
    return !this.disabled() && this.content().trim().length > 0;
  });

  protected onInput(event: Event) {
    this.content.set((event.target as HTMLInputElement).value);
  }

  protected onSubmit(event: Event) {
    event.preventDefault();
    if (!this.canSend()) {
      return;
    }
    this.messageSent.emit(this.content().trim());
    this.content.set('');
  }

  protected toggleGifPicker(): void {
    if (this.disabled()) {
      return;
    }
    this.gifPickerOpen.update((open) => !open);
  }

  protected closeGifPicker(): void {
    this.gifPickerOpen.set(false);
  }

  protected onGifSelected(url: string): void {
    if (this.disabled()) {
      return;
    }
    this.messageSent.emit(url);
    this.gifPickerOpen.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.gifPickerOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.gifPickerOpen.set(false);
    }
  }
}
