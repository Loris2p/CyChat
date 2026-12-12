import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds and auto-dismisses a toast after duration', () => {
    service.error('Erreur réseau', 3000);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].level).toBe('error');

    vi.advanceTimersByTime(3000);
    expect(service.toasts().length).toBe(0);
  });

  it('dismisses a toast manually by id', () => {
    const id = service.info('Info', 0);
    expect(service.toasts().length).toBe(1);
    service.dismiss(id);
    expect(service.toasts().length).toBe(0);
  });
});
