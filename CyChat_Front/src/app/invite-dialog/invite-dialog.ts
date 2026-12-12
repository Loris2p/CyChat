import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  computed,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { ChatDataService } from '../core/data/chat-data.service';
import { Server } from '../core/models/chat.models';

@Component({
  selector: 'invite-dialog',
  templateUrl: './invite-dialog.html',
  styleUrl: './invite-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InviteDialog {
  private readonly data = inject(ChatDataService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private activeRequest?: Subscription;
  private copiedTimer?: ReturnType<typeof setTimeout>;

  protected readonly server = signal<Server | null>(null);
  protected readonly code = signal('');
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly copied = signal(false);

  open(server: Server): void {
    this.activeRequest?.unsubscribe();
    this.clearCopiedTimer();
    this.server.set(server);
    this.code.set('');
    this.error.set('');
    this.copied.set(false);
    this.loading.set(true);
    this.dialog().nativeElement.showModal();

    this.activeRequest = this.data.getServerInvite(server.id).subscribe({
      next: ({ code }) => {
        this.code.set(code);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(err instanceof Error ? err.message : 'Impossible de récupérer le code.');
      },
    });
  }

  protected close(): void {
    this.activeRequest?.unsubscribe();
    this.clearCopiedTimer();
    this.dialog().nativeElement.close();
  }

  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected copyLink(): void {
    const value = this.link();
    if (!value) {
      return;
    }
    navigator.clipboard?.writeText(value).then(
      () => {
        this.copied.set(true);
        this.clearCopiedTimer();
        this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
      },
      () => {
        this.error.set('Impossible de copier le lien dans le presse-papiers.');
      },
    );
  }

  protected regenerate(): void {
    const current = this.server();
    if (!current || this.loading()) {
      return;
    }
    this.activeRequest?.unsubscribe();
    this.clearCopiedTimer();
    this.copied.set(false);
    this.error.set('');
    this.loading.set(true);

    this.activeRequest = this.data.regenerateServerInvite(current.id).subscribe({
      next: ({ code }) => {
        this.code.set(code);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(err instanceof Error ? err.message : 'Impossible de régénérer le code.');
      },
    });
  }

  private clearCopiedTimer(): void {
    if (this.copiedTimer !== undefined) {
      clearTimeout(this.copiedTimer);
      this.copiedTimer = undefined;
    }
  }

  protected readonly link = computed(() =>
    this.code() ? `${window.location.origin}/invite/${encodeURIComponent(this.code())}` : '',
  );
}
