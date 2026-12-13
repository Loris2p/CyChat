import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HomePage } from './home-page';

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render heading and login link', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Bienvenue sur CyChat');
    const link = el.querySelector('a[href="/login"]');
    expect(link).toBeTruthy();
  });

  it('should switch demo channel messages when clicking a channel button', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const buttons = el.querySelectorAll<HTMLButtonElement>('.channel-btn');
    expect(buttons.length).toBe(2);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');

    buttons[1].click();
    await fixture.whenStable();

    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.chat-channel')?.textContent).toContain('secret');
    expect(el.querySelector('.preview-messages')?.textContent).toContain('Geoguessr ?');
  });
});
