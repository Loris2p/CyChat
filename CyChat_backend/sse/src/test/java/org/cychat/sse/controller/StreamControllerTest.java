package org.cychat.sse.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;

import java.util.UUID;
import java.util.Set;
import org.cychat.sse.service.PresenceService;
import org.cychat.sse.service.RedisEventSubscriber;
import org.cychat.sse.service.UserCommunityClient;
import org.junit.jupiter.api.Test;
import org.springframework.http.codec.ServerSentEvent;
import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

class StreamControllerTest {

    private static final UUID LOCAL_DEFAULT_USER_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID REQUESTED_USER_ID =
            UUID.fromString("8be2198d-a5a2-42d4-8a5e-daca0240111a");

    private final RedisEventSubscriber eventSubscriber = mock(RedisEventSubscriber.class);
    private final PresenceService presenceService = mock(PresenceService.class);
    private final UserCommunityClient userCommunityClient = mock(UserCommunityClient.class);
    private final StreamController streamController =
            new StreamController(eventSubscriber, presenceService, userCommunityClient);

    @Test
    void usesProvidedUserIdAndRemovesPresenceWhenStreamCloses() {
        when(presenceService.openConnection(REQUESTED_USER_ID)).thenReturn(Mono.just(1L));
        when(presenceService.closeConnection(REQUESTED_USER_ID)).thenReturn(Mono.just(1L));
        when(userCommunityClient.findServerIds(REQUESTED_USER_ID)).thenReturn(Mono.just(Set.of()));
        when(eventSubscriber.subscribeEvents(anySet(), eq(REQUESTED_USER_ID)))
                .thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable stream = streamController.openEventStream(null, REQUESTED_USER_ID, null).subscribe();
        stream.dispose();

        verify(presenceService).openConnection(REQUESTED_USER_ID);
        verify(presenceService).closeConnection(REQUESTED_USER_ID);
    }

    @Test
    void resolvesUserIdFromBearerTokenWhenAuthorizationHeaderIsProvided() {
        String bearerToken = "Bearer test-jwt-token";
        when(userCommunityClient.findCurrentUserId(bearerToken)).thenReturn(Mono.just(REQUESTED_USER_ID));
        when(presenceService.openConnection(REQUESTED_USER_ID)).thenReturn(Mono.just(1L));
        when(presenceService.closeConnection(REQUESTED_USER_ID)).thenReturn(Mono.just(1L));
        when(userCommunityClient.findServerIds(REQUESTED_USER_ID)).thenReturn(Mono.just(Set.of()));
        when(eventSubscriber.subscribeEvents(anySet(), eq(REQUESTED_USER_ID)))
                .thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable stream = streamController.openEventStream(null, null, bearerToken).subscribe();
        stream.dispose();

        verify(userCommunityClient).findCurrentUserId(bearerToken);
        verify(presenceService).openConnection(REQUESTED_USER_ID);
        verify(presenceService).closeConnection(REQUESTED_USER_ID);
    }

    @Test
    void usesLocalFallbackWhenNoUserIdIsProvided() {
        when(presenceService.openConnection(LOCAL_DEFAULT_USER_ID)).thenReturn(Mono.just(1L));
        when(presenceService.closeConnection(LOCAL_DEFAULT_USER_ID)).thenReturn(Mono.just(1L));
        when(userCommunityClient.findServerIds(LOCAL_DEFAULT_USER_ID)).thenReturn(Mono.just(Set.of()));
        when(eventSubscriber.subscribeEvents(anySet(), eq(LOCAL_DEFAULT_USER_ID)))
                .thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable stream = streamController.openEventStream(null, null, null).subscribe();
        stream.dispose();

        verify(presenceService).openConnection(LOCAL_DEFAULT_USER_ID);
        verify(presenceService).closeConnection(LOCAL_DEFAULT_USER_ID);
    }

    @Test
    void closesEachStreamIndependentlyForTheSameUser() {
        when(presenceService.openConnection(REQUESTED_USER_ID))
                .thenReturn(Mono.just(1L), Mono.just(2L));
        when(presenceService.closeConnection(REQUESTED_USER_ID))
                .thenReturn(Mono.just(0L), Mono.just(2L));
        when(userCommunityClient.findServerIds(REQUESTED_USER_ID)).thenReturn(Mono.just(Set.of()));
        when(eventSubscriber.subscribeEvents(anySet(), eq(REQUESTED_USER_ID)))
                .thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable firstStream = streamController.openEventStream(null, REQUESTED_USER_ID, null).subscribe();
        Disposable secondStream = streamController.openEventStream(null, REQUESTED_USER_ID, null).subscribe();

        firstStream.dispose();
        verify(presenceService, times(1)).closeConnection(REQUESTED_USER_ID);

        secondStream.dispose();
        verify(presenceService, times(2)).closeConnection(REQUESTED_USER_ID);
    }
}
