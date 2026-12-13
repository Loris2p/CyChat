import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { GifItem, KlipyService } from '../core/gifs/klipy.service';
import { GifPicker } from './gif-picker';

describe('GifPicker', () => {
  const sampleGifs: GifItem[] = [
    {
      id: '1',
      title: 'Happy cat',
      previewUrl: 'https://static.klipy.com/ii/1/sm.webp',
      url: 'https://static.klipy.com/ii/1/md.gif',
      width: 220,
      height: 160,
    },
  ];

  let fixture: ComponentFixture<GifPicker>;
  let klipyMock: {
    isConfigured: boolean;
    getTrending: ReturnType<typeof vi.fn>;
    search: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    klipyMock = {
      isConfigured: true,
      getTrending: vi.fn().mockReturnValue(of(sampleGifs)),
      search: vi.fn().mockReturnValue(of(sampleGifs)),
    };

    await TestBed.configureTestingModule({
      imports: [GifPicker],
      providers: [{ provide: KlipyService, useValue: klipyMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(GifPicker);
    await fixture.whenStable();
  });

  it('loads trending gifs on init and renders them', () => {
    expect(klipyMock.getTrending).toHaveBeenCalledTimes(1);
    const buttons = fixture.nativeElement.querySelectorAll('button.gif-btn');
    expect(buttons.length).toBe(1);
  });

  it('emits selected GIF URL on click', () => {
    const selectedSpy = vi.fn();
    fixture.componentInstance.selected.subscribe(selectedSpy);

    const btn = fixture.nativeElement.querySelector('button.gif-btn') as HTMLButtonElement;
    btn.click();

    expect(selectedSpy).toHaveBeenCalledWith('https://static.klipy.com/ii/1/md.gif');
  });

  it('emits closed on close button click and Escape key', () => {
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    const closeBtn = fixture.nativeElement.querySelector('button.close-btn') as HTMLButtonElement;
    closeBtn.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(closedSpy).toHaveBeenCalledTimes(2);
  });

  it('shows an error message when Klipy fails', async () => {
    klipyMock.getTrending.mockReturnValue(throwError(() => new Error('network')));

    const errorFixture = TestBed.createComponent(GifPicker);
    await errorFixture.whenStable();

    const status = errorFixture.nativeElement.querySelector('.status.error');
    expect(status?.textContent).toContain('Impossible de charger les GIFs.');
  });
});
