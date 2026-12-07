import { Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroPaperAirplane } from '@ng-icons/heroicons/outline';
@Component({
  imports: [NgIcon],
  viewProviders: [provideIcons({ heroPaperAirplane })],
  selector: 'app-message-input',
  styleUrl: './message-input.css',
  templateUrl: './message-input.html',
})
export class MessageInput {
  readonly placeholder = input('...');
  readonly disabled = input(false);
  readonly messageSent = output<string>();

  protected readonly content = signal('');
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
}
