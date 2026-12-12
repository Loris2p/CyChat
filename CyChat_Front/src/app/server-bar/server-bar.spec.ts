import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ServerBar } from './server-bar';

describe('ServerBar', () => {
  let component: ServerBar;
  let fixture: ComponentFixture<ServerBar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ServerBar],
    }).compileComponents();

    fixture = TestBed.createComponent(ServerBar);
    fixture.componentRef.setInput('servers', []);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
