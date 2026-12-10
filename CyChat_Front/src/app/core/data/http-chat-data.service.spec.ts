import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiError } from './api-error';
import { HttpChatDataService } from './http-chat-data.service';

describe('HttpChatDataService', () => {
  let service: HttpChatDataService;
  let httpMock: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpChatDataService],
    });
    service = TestBed.inject(HttpChatDataService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches current user from GET /users/me', async () => {
    const promise = firstValueFrom(service.getCurrentUser());
    const req = httpMock.expectOne(`${base}/users/me`);
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'u1', pseudo: 'Alice', avatarUrl: null, createdAt: '2026-12-10T00:00:00Z' });

    const user = await promise;
    expect(user.pseudo).toBe('Alice');
  });

  it('short-circuits getUsersByIds when ids is empty', async () => {
    const users = await firstValueFrom(service.getUsersByIds([]));
    expect(users).toEqual([]);
    httpMock.expectNone(`${base}/users`);
  });

  it('deduplicates ids in getUsersByIds', async () => {
    const promise = firstValueFrom(service.getUsersByIds(['u1', 'u2', 'u1']));
    const req = httpMock.expectOne(
      (r) => r.url === `${base}/users` && r.params.get('ids') === 'u1,u2',
    );
    expect(req.request.method).toBe('GET');
    req.flush([]);
    await expect(promise).resolves.toEqual([]);
  });

  it('maps presence response to onlineUserIds array', async () => {
    const promise = firstValueFrom(service.getOnlineUserIds('srv-1'));
    const req = httpMock.expectOne(`${base}/presence/servers/srv-1`);
    expect(req.request.method).toBe('GET');
    req.flush({ serverId: 'srv-1', onlineUserIds: ['u1', 'u3'] });

    await expect(promise).resolves.toEqual(['u1', 'u3']);
  });

  it('passes optional before and limit params for getMessages', async () => {
    const promise = firstValueFrom(service.getMessages('ch-1', 'cur-42', 25));
    const req = httpMock.expectOne(
      (r) =>
        r.url === `${base}/channels/ch-1/messages` &&
        r.params.get('before') === 'cur-42' &&
        r.params.get('limit') === '25',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], nextCursor: null });

    await expect(promise).resolves.toEqual({ items: [], nextCursor: null });
  });

  it('sends JSON body for createServer, joinServer and sendMessage', async () => {
    const createPromise = firstValueFrom(service.createServer('CY Tech'));
    const createReq = httpMock.expectOne(`${base}/servers`);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual({ name: 'CY Tech' });
    createReq.flush({ id: 's1', name: 'CY Tech', myRole: 'ADMIN', createdAt: '2026-12-10T00:00:00Z' });
    await createPromise;

    const joinPromise = firstValueFrom(service.joinServer('INVITE123'));
    const joinReq = httpMock.expectOne(`${base}/servers/join`);
    expect(joinReq.request.method).toBe('POST');
    expect(joinReq.request.body).toEqual({ inviteCode: 'INVITE123' });
    joinReq.flush({ id: 's2', name: 'Club', myRole: 'MEMBER', createdAt: '2026-12-10T00:00:00Z' });
    await joinPromise;

    const msgPromise = firstValueFrom(service.sendMessage('ch-1', 'Salut'));
    const msgReq = httpMock.expectOne(`${base}/channels/ch-1/messages`);
    expect(msgReq.request.method).toBe('POST');
    expect(msgReq.request.body).toEqual({ content: 'Salut' });
    msgReq.flush({
      id: 'm1',
      channelId: 'ch-1',
      authorId: 'u1',
      content: 'Salut',
      createdAt: '2026-12-10T00:00:00Z',
    });
    await msgPromise;
  });

  it('converts RFC 7807 ProblemDetail errors into ApiError', async () => {
    const promise = firstValueFrom(service.joinServer('BAD'));
    const req = httpMock.expectOne(`${base}/servers/join`);
    req.flush(
      {
        title: 'Not Found',
        status: 404,
        detail: "Code d'invitation introuvable.",
      },
      { status: 404, statusText: 'Not Found' },
    );

    await expect(promise).rejects.toThrowError(ApiError);
    await expect(promise).rejects.toMatchObject({
      status: 404,
      message: "Code d'invitation introuvable.",
    });
  });
});
