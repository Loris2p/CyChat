package org.cychat.sse.controller;

import java.time.Duration;
import java.util.UUID;
import org.cychat.sse.service.PresenceService;
import org.cychat.sse.service.RedisEventSubscriber;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;

@RestController
@RequestMapping("/api/v1/stream")
public class StreamController {

    private static final Duration KEEPALIVE_INTERVAL = Duration.ofSeconds(25);
    private static final UUID LOCAL_DEFAULT_USER_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final Logger log = LoggerFactory.getLogger(StreamController.class);

    private final RedisEventSubscriber eventSubscriber;
    private final PresenceService presenceService;

    public StreamController(RedisEventSubscriber eventSubscriber, PresenceService presenceService) {
        this.eventSubscriber = eventSubscriber;
        this.presenceService = presenceService;
    }

    @GetMapping(path = "/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> openEventStream(
            @RequestHeader(name = "Last-Event-ID", required = false) String lastEventId,
            @RequestHeader(name = "X-User-Id", required = false) UUID requestedUserId) {
        UUID userId = requestedUserId != null ? requestedUserId : LOCAL_DEFAULT_USER_ID;
        Flux<ServerSentEvent<String>> keepaliveFlux = Flux.interval(KEEPALIVE_INTERVAL)
                .flatMap(seq -> presenceService.refreshConnection(userId)
                        .thenReturn(ServerSentEvent.<String>builder()
                                .comment("keepalive")
                                .build()));

        return presenceService.openConnection(userId)
                .thenMany(Flux.merge(eventSubscriber.subscribeEvents(), keepaliveFlux))
                .doFinally(signal -> presenceService.closeConnection(userId)
                        .doOnError(error -> log.warn("Failed to remove presence after SSE stream closed", error))
                        .subscribe());
    }
}