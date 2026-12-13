import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { KLIPY_API_KEY, KlipyService, isKlipyGifUrl } from './klipy.service';

describe('isKlipyGifUrl', () => {
  it('accepts valid https static.klipy.com gif and webp URLs', () => {
    expect(isKlipyGifUrl('https://static.klipy.com/ii/abc/hello.gif')).toBe(true);
    expect(isKlipyGifUrl('  https://static.klipy.com/ii/abc/hello.webp  ')).toBe(true);
    expect(isKlipyGifUrl('https://static.klipy.com/ii/abc/hello.GIF?foo=1')).toBe(true);
  });

  it('rejects non-https, other hosts, non-gif extensions, and mixed text', () => {
    expect(isKlipyGifUrl('http://static.klipy.com/ii/abc/hello.gif')).toBe(false);
    expect(isKlipyGifUrl('https://evil.example.com/hello.gif')).toBe(false);
    expect(isKlipyGifUrl('https://static.klipy.com/ii/abc/hello.png')).toBe(false);
    expect(isKlipyGifUrl('regarde https://static.klipy.com/ii/abc/hello.gif')).toBe(false);
    expect(isKlipyGifUrl('hello world')).toBe(false);
    expect(isKlipyGifUrl('')).toBe(false);
  });
});

describe('KlipyService', () => {
  let service: KlipyService;
  let httpMock: HttpTestingController;

  const sampleResponse = {
    result: true,
    data: {
      data: [
        {
          id: 42,
          slug: 'hello-42',
          title: 'Hello',
          file: {
            sm: {
              webp: {
                url: 'https://static.klipy.com/ii/42/sm.webp',
                width: 220,
                height: 160,
              },
            },
            md: {
              gif: {
                url: 'https://static.klipy.com/ii/42/md.gif',
                width: 480,
                height: 360,
              },
            },
          },
        },
        {
          id: 99,
          title: 'Invalid host',
          file: {
            md: {
              gif: {
                url: 'https://other.example.com/bad.gif',
              },
            },
          },
        },
      ],
    },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KLIPY_API_KEY, useValue: 'test-key' },
      ],
    });
    service = TestBed.inject(KlipyService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches and caches trending gifs', async () => {
    const firstCall = firstValueFrom(service.getTrending(12));
    const req = httpMock.expectOne(
      (r) =>
        r.url === 'https://api.klipy.com/api/v1/test-key/gifs/trending' &&
        r.params.get('per_page') === '12',
    );
    expect(req.request.method).toBe('GET');
    req.flush(sampleResponse);

    const first = await firstCall;
    expect(first).toEqual([
      {
        id: '42',
        title: 'Hello',
        previewUrl: 'https://static.klipy.com/ii/42/sm.webp',
        url: 'https://static.klipy.com/ii/42/md.gif',
        width: 220,
        height: 160,
      },
    ]);

    const second = await firstValueFrom(service.getTrending(12));
    expect(second).toEqual(first);
    httpMock.expectNone('https://api.klipy.com/api/v1/test-key/gifs/trending');
  });

  it('searches gifs by query', async () => {
    const promise = firstValueFrom(service.search('cat', 10));
    const req = httpMock.expectOne(
      (r) =>
        r.url === 'https://api.klipy.com/api/v1/test-key/gifs/search' &&
        r.params.get('q') === 'cat' &&
        r.params.get('per_page') === '10',
    );
    req.flush(sampleResponse);

    const items = await promise;
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('42');
  });

  it('delegates empty search query to trending', async () => {
    const promise = firstValueFrom(service.search('   '));
    const req = httpMock.expectOne(
      (r) => r.url === 'https://api.klipy.com/api/v1/test-key/gifs/trending',
    );
    req.flush(sampleResponse);

    const items = await promise;
    expect(items).toHaveLength(1);
  });

  it('returns empty array without HTTP call when API key is missing', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KLIPY_API_KEY, useValue: '' },
      ],
    });
    const unconfigured = TestBed.inject(KlipyService);
    const mock = TestBed.inject(HttpTestingController);

    expect(unconfigured.isConfigured).toBe(false);
    expect(await firstValueFrom(unconfigured.getTrending())).toEqual([]);
    expect(await firstValueFrom(unconfigured.search('hello'))).toEqual([]);
    mock.verify();
  });
});
