import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroMagnifyingGlass, heroXMark } from '@ng-icons/heroicons/outline';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { GifItem, KlipyService } from '../core/gifs/klipy.service';

@Component({
  selector: 'gif-picker',
  imports: [NgIcon],
  providers: [provideIcons({ heroMagnifyingGlass, heroXMark })],
  templateUrl: './gif-picker.html',
  styleUrl: './gif-picker.css',
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class GifPicker {
  private readonly klipy = inject(KlipyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly query$ = new Subject<string>();

  readonly selected = output<string>();
  readonly closed = output<void>();

  protected readonly isConfigured = this.klipy.isConfigured;
  protected readonly query = signal('');
  protected readonly gifs = signal<GifItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    afterNextRender(() => {
      this.searchInput()?.nativeElement.focus();
    });

    if (!this.isConfigured) {
      return;
    }

    this.query$
      .pipe(
        debounceTime(350),
        startWith(''),
        distinctUntilChanged(),
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap((term) =>
          (term.trim() ? this.klipy.search(term) : this.klipy.getTrending()).pipe(
            catchError(() => {
              this.error.set('Impossible de charger les GIFs.');
              return of<GifItem[]>([]);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => {
        this.gifs.set(items);
        this.loading.set(false);
      });
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.query.set(value);
    this.query$.next(value);
  }

  protected selectGif(gif: GifItem): void {
    this.selected.emit(gif.url);
  }

  protected close(): void {
    this.closed.emit();
  }

  protected onEscape(): void {
    this.close();
  }
}
