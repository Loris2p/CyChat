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
});
