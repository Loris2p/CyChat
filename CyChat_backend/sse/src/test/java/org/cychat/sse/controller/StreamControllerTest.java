package org.cychat.sse.controller;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.UUID;
import org.cychat.sse.service.PresenceService;
import org.cychat.sse.service.RedisEventSubscriber;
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
    private final StreamController streamController =
            new StreamController(eventSubscriber, presenceService);

    @Test
    void usesProvidedUserIdAndRemovesPresenceWhenStreamCloses() {
        when(presenceService.markOnline(REQUESTED_USER_ID)).thenReturn(Mono.just(true));
        when(presenceService.markOffline(REQUESTED_USER_ID)).thenReturn(Mono.just(1L));
        when(eventSubscriber.subscribeEvents()).thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable stream = streamController.openEventStream(null, REQUESTED_USER_ID).subscribe();
        stream.dispose();

        verify(presenceService).markOnline(REQUESTED_USER_ID);
        verify(presenceService).markOffline(REQUESTED_USER_ID);
    }

    @Test
    void usesLocalFallbackWhenNoUserIdIsProvided() {
        when(presenceService.markOnline(LOCAL_DEFAULT_USER_ID)).thenReturn(Mono.just(true));
        when(presenceService.markOffline(LOCAL_DEFAULT_USER_ID)).thenReturn(Mono.just(1L));
        when(eventSubscriber.subscribeEvents()).thenReturn(Flux.<ServerSentEvent<String>>never());

        Disposable stream = streamController.openEventStream(null, null).subscribe();
        stream.dispose();

        verify(presenceService).markOnline(LOCAL_DEFAULT_USER_ID);
        verify(presenceService).markOffline(LOCAL_DEFAULT_USER_ID);
    }
}
