import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockChatDataService } from '../core/data/mock-chat-data.service';
import { ChatDataService } from '../core/data/chat-data.service';
import { ServerDialog } from './server-dialog';

describe('ServerDialog', () => {
  let component: ServerDialog;
  let fixture: ComponentFixture<ServerDialog>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ServerDialog],
      providers: [{ provide: ChatDataService, useClass: MockChatDataService }],
    }).compileComponents();

    fixture = TestBed.createComponent(ServerDialog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
