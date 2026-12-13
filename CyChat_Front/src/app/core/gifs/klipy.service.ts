import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface GifItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
  width: number;
  height: number;
}

interface KlipyMediaVariant {
  url?: string;
  width?: number;
  height?: number;
}

interface KlipyMediaSize {
  gif?: KlipyMediaVariant;
  webp?: KlipyMediaVariant;
}

interface KlipyRawGif {
  id?: string | number;
  slug?: string;
  title?: string;
  file?: {
    hd?: KlipyMediaSize;
    md?: KlipyMediaSize;
    sm?: KlipyMediaSize;
    xs?: KlipyMediaSize;
  };
}

interface KlipyApiResponse {
  result?: boolean;
  data?: {
    data?: KlipyRawGif[];
  };
}

export const KLIPY_API_KEY = new InjectionToken<string>('KLIPY_API_KEY', {
  providedIn: 'root',
  factory: () => environment.klipyApiKey,
});

const KLIPY_API_BASE = 'https://api.klipy.com/api/v1';
const KLIPY_MEDIA_HOST = 'static.klipy.com';
const ALLOWED_EXTENSIONS = /\.(gif|webp)$/i;

export function isKlipyGifUrl(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === KLIPY_MEDIA_HOST &&
      ALLOWED_EXTENSIONS.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class KlipyService {
  private readonly http = inject(HttpClient);
  private readonly apiKey = inject(KLIPY_API_KEY).trim();
  private trendingCache: GifItem[] | null = null;

  get isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  getTrending(perPage = 24): Observable<GifItem[]> {
    if (!this.isConfigured) {
      return of([]);
    }
    if (this.trendingCache) {
      return of(this.trendingCache);
    }

    const params = new HttpParams()
      .set('per_page', String(perPage))
      .set('customer_id', 'cychat-web')
      .set('locale', 'fr');

    return this.http
      .get<KlipyApiResponse>(`${KLIPY_API_BASE}/${encodeURIComponent(this.apiKey)}/gifs/trending`, {
        params,
      })
      .pipe(
        map((res) => this.mapItems(res)),
        tap((items) => {
          this.trendingCache = items;
        }),
      );
  }

  search(query: string, perPage = 24): Observable<GifItem[]> {
    const trimmed = query.trim();
    if (!trimmed) {
      return this.getTrending(perPage);
    }
    if (!this.isConfigured) {
      return of([]);
    }

    const params = new HttpParams()
      .set('q', trimmed)
      .set('per_page', String(perPage))
      .set('customer_id', 'cychat-web')
      .set('locale', 'fr');

    return this.http
      .get<KlipyApiResponse>(`${KLIPY_API_BASE}/${encodeURIComponent(this.apiKey)}/gifs/search`, {
        params,
      })
      .pipe(map((res) => this.mapItems(res)));
  }

  private mapItems(response: KlipyApiResponse): GifItem[] {
    const rawItems = response.data?.data ?? [];
    const mapped: GifItem[] = [];

    for (const raw of rawItems) {
      const preview =
        raw.file?.sm?.webp ??
        raw.file?.md?.webp ??
        raw.file?.sm?.gif ??
        raw.file?.md?.gif ??
        raw.file?.hd?.gif;
      const full =
        raw.file?.md?.gif ??
        raw.file?.hd?.gif ??
        raw.file?.md?.webp ??
        raw.file?.hd?.webp;

      if (!preview?.url || !full?.url || !isKlipyGifUrl(full.url)) {
        continue;
      }

      mapped.push({
        id: String(raw.id ?? raw.slug ?? full.url),
        title: raw.title?.trim() || 'GIF',
        previewUrl: preview.url,
        url: full.url,
        width: preview.width ?? full.width ?? 200,
        height: preview.height ?? full.height ?? 200,
      });
    }

    return mapped;
  }
}
