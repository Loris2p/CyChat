import { Component, input, output, signal, ElementRef, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroPencilSquare, heroTrash, heroBars3, heroUsers } from '@ng-icons/heroicons/outline';

@Component({
  selector: 'chat-header',
  imports: [NgIcon],
  providers: [provideIcons({ heroPencilSquare, heroTrash, heroBars3, heroUsers })],
  templateUrl: './chat-header.html',
  styleUrl: './chat-header.css',
})
export class ChatHeader {
  readonly channelName = input('');
  readonly serverName = input('');
  readonly isAdmin = input(false);

  readonly navOpen = input(false);
  readonly membersOpen = input(false);

  readonly navToggled = output<void>();
  readonly membersToggled = output<void>();

  private readonly navButton = viewChild<ElementRef<HTMLButtonElement>>('navButton');
  private readonly membersButton = viewChild<ElementRef<HTMLButtonElement>>('membersButton');

  readonly channelRenameRequested = output<string>();
  readonly channelDeleteRequested = output<void>();

  protected readonly editing = signal(false);
  protected readonly draft = signal('');

  protected startEdit(): void {
    this.draft.set(this.channelName());
    this.editing.set(true);
  }

  protected onDraftInput(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
  }

  protected submitEdit(event: Event): void {
    event.preventDefault();
    const trimmed = this.draft().trim();
    this.editing.set(false);
    if (!trimmed || trimmed === this.channelName()) return;
    this.channelRenameRequested.emit(trimmed);
  }

  focusNavButton(): void {
    this.navButton()?.nativeElement.focus();
  }

  focusMembersButton(): void {
    this.membersButton()?.nativeElement.focus();
  }
}