import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageItem } from './message-item';

describe('MessageItem', () => {
  let component: MessageItem;
  let fixture: ComponentFixture<MessageItem>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageItem],
    }).compileComponents();

    fixture = TestBed.createComponent(MessageItem);
    fixture.componentRef.setInput('message', {
      id: 'm1',
      channelId: 'c1',
      authorId: 'u1',
      content: 'Bonjour',
      createdAt: '2026-12-10T00:00:00Z',
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders a Klipy GIF URL as an image and hides the edit button', async () => {
    const gifUrl = 'https://static.klipy.com/ii/42/hello.gif';
    fixture.componentRef.setInput('isMe', true);
    fixture.componentRef.setInput('canDelete', true);
    fixture.componentRef.setInput('message', {
      id: 'm2',
      channelId: 'c1',
      authorId: 'u1',
      content: gifUrl,
      createdAt: '2026-12-10T00:00:00Z',
    });
    await fixture.whenStable();

    const img = fixture.nativeElement.querySelector('img.gif') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.src).toBe(gifUrl);
    expect(fixture.nativeElement.querySelector('p.content')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[aria-label="Modifier le message"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('button[aria-label="Supprimer le message"]'),
    ).not.toBeNull();
  });

  it('renders non-Klipy URLs as plain text', async () => {
    const externalUrl = 'https://example.com/not-klipy.gif';
    fixture.componentRef.setInput('message', {
      id: 'm3',
      channelId: 'c1',
      authorId: 'u1',
      content: externalUrl,
      createdAt: '2026-12-10T00:00:00Z',
    });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('img.gif')).toBeNull();
    expect(fixture.nativeElement.querySelector('p.content')?.textContent).toBe(externalUrl);
  });
});
