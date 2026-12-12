import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ChatDataService } from '../core/data/chat-data.service';
import { Server } from '../core/models/chat.models';
import { InviteDialog } from './invite-dialog';

describe('InviteDialog', () => {
  let component: InviteDialog;
  let fixture: ComponentFixture<InviteDialog>;
  let dataMock: {
    getServerInvite: ReturnType<typeof vi.fn>;
    regenerateServerInvite: ReturnType<typeof vi.fn>;
  };

  const adminServer: Server = {
    id: 'srv-1',
    name: 'CY Tech',
    myRole: 'ADMIN',
    createdAt: '2026-12-10T00:00:00Z',
  };

  const memberServer: Server = {
    ...adminServer,
    id: 'srv-2',
    myRole: 'MEMBER',
  };

  beforeEach(async () => {
    dataMock = {
      getServerInvite: vi.fn().mockReturnValue(of({ code: 'INVITE1234' })),
      regenerateServerInvite: vi.fn().mockReturnValue(of({ code: 'NEWCODE999' })),
    };

    await TestBed.configureTestingModule({
      imports: [InviteDialog],
      providers: [{ provide: ChatDataService, useValue: dataMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(InviteDialog);
    component = fixture.componentInstance;

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();

    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads invite code on open and shows regenerate button for ADMIN', () => {
    component.open(adminServer);
    fixture.detectChanges();

    expect(dataMock.getServerInvite).toHaveBeenCalledWith('srv-1');
    const input = fixture.nativeElement.querySelector('#server-invite-code') as HTMLInputElement;
    expect(input.value).toBe('INVITE1234');
    expect(fixture.nativeElement.textContent).toContain('Régénérer le code');
  });

  it('hides regenerate button for MEMBER', () => {
    component.open(memberServer);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Régénérer le code');
  });

  it('regenerates invite code when ADMIN clicks regenerate', () => {
    component.open(adminServer);
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const regenBtn = buttons.find((b) => b.textContent?.includes('Régénérer'));
    expect(regenBtn).toBeTruthy();

    regenBtn!.click();
    fixture.detectChanges();

    expect(dataMock.regenerateServerInvite).toHaveBeenCalledWith('srv-1');
    const input = fixture.nativeElement.querySelector('#server-invite-code') as HTMLInputElement;
    expect(input.value).toBe('NEWCODE999');
  });
});
