import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { KlipyService } from '../core/gifs/klipy.service';
import { MessageInput } from './message-input';

describe('MessageInput', () => {
  let component: MessageInput;
  let fixture: ComponentFixture<MessageInput>;

  const getInput = (): HTMLInputElement =>
    fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const getButton = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
  const getForm = (): HTMLFormElement =>
    fixture.nativeElement.querySelector('form') as HTMLFormElement;

  const typeMessage = (value: string): void => {
    const input = getInput();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageInput],
      providers: [
        {
          provide: KlipyService,
          useValue: {
            isConfigured: true,
            getTrending: () =>
              of([
                {
                  id: '1',
                  title: 'Wave',
                  previewUrl: 'https://static.klipy.com/ii/1/sm.webp',
                  url: 'https://static.klipy.com/ii/1/md.gif',
                  width: 200,
                  height: 150,
                },
              ]),
            search: () => of([]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MessageInput);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should disable submit button initially and use default placeholder', () => {
    expect(getButton().disabled).toBe(true);
    expect(getInput().placeholder).toBe('...');
  });

  it('should keep submit disabled and not emit for whitespace-only input', () => {
    const sent = vi.fn();
    component.messageSent.subscribe(sent);

    typeMessage('   \t  ');
    expect(getButton().disabled).toBe(true);

    getForm().dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    expect(sent).not.toHaveBeenCalled();
  });

  it('should emit trimmed message and reset input on submit', () => {
    const sent = vi.fn();
    component.messageSent.subscribe(sent);

    typeMessage('  Bonjour CyChat !  ');
    expect(getButton().disabled).toBe(false);

    getForm().dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent).toHaveBeenCalledWith('Bonjour CyChat !');
    expect(getInput().value).toBe('');
    expect(getButton().disabled).toBe(true);
  });

  it('should disable input and button and block submit when disabled input is true', () => {
    const sent = vi.fn();
    component.messageSent.subscribe(sent);

    typeMessage('Message bloqué');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(getInput().disabled).toBe(true);
    expect(getButton().disabled).toBe(true);

    getForm().dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    expect(sent).not.toHaveBeenCalled();
  });

  it('should reflect custom placeholder input', () => {
    fixture.componentRef.setInput('placeholder', 'Envoyer un message dans #general');
    fixture.detectChanges();

    expect(getInput().placeholder).toBe('Envoyer un message dans #general');
  });

  it('should open gif picker and emit selected gif URL', async () => {
    const sent = vi.fn();
    component.messageSent.subscribe(sent);

    const gifToggle = fixture.nativeElement.querySelector('button.gif-toggle') as HTMLButtonElement;
    gifToggle.click();
    await fixture.whenStable();

    const gifBtn = fixture.nativeElement.querySelector('button.gif-btn') as HTMLButtonElement;
    expect(gifBtn).not.toBeNull();

    gifBtn.click();
    await fixture.whenStable();

    expect(sent).toHaveBeenCalledWith('https://static.klipy.com/ii/1/md.gif');
    expect(fixture.nativeElement.querySelector('gif-picker')).toBeNull();
  });
});
