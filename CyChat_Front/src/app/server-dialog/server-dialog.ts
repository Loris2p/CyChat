import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroXMark } from '@ng-icons/heroicons/outline';
import { Observable } from 'rxjs';
import { ChatDataService } from '../core/data/chat-data.service';
import { Server } from '../core/models/chat.models';

@Component({
  selector: 'server-dialog',
  imports: [ReactiveFormsModule, NgIcon],
  providers: [provideIcons({ heroXMark })],
  templateUrl: './server-dialog.html',
  styleUrl: './server-dialog.css',
})
export class ServerDialog {
  private readonly data = inject(ChatDataService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly serverAdded = output<Server>();

  protected readonly createForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50), Validators.pattern(/\S/)],
    }),
  });

  protected readonly joinForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
  });

  protected readonly pending = signal(false);
  protected readonly createError = signal('');
  protected readonly joinError = signal('');

  open(inviteCode?: string): void {
    this.createForm.reset();
    this.joinForm.reset();
    if (inviteCode) this.joinForm.controls.code.setValue(inviteCode);
    this.createError.set('');
    this.joinError.set('');
    this.pending.set(false);
    this.dialog().nativeElement.showModal();
    if (inviteCode) document.getElementById('invite-code')?.focus();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected create(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const name = this.createForm.controls.name.value.trim();
    this.submit(this.data.createServer(name), this.createError);
  }

  protected join(): void {
    if (this.joinForm.invalid) {
      this.joinForm.markAllAsTouched();
      return;
    }
    const code = this.joinForm.controls.code.value.trim();
    this.submit(this.data.joinServer(code), this.joinError);
  }

  private submit(request: Observable<Server>, errorSignal: { set(value: string): void }): void {
    this.createError.set('');
    this.joinError.set('');
    this.pending.set(true);

    request.subscribe({
      next: (server) => {
        this.pending.set(false);
        this.serverAdded.emit(server);
        this.close();
      },
      error: (err: unknown) => {
        this.pending.set(false);
        errorSignal.set(err instanceof Error ? err.message : 'Une erreur est survenue.');
      },
    });
  }
}