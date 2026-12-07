package org.cychat.sse.controller;

import java.time.Duration;
import org.cychat.sse.service.RedisEventSubscriber;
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

    private final RedisEventSubscriber eventSubscriber;

    public StreamController(RedisEventSubscriber eventSubscriber) {
        this.eventSubscriber = eventSubscriber;
    }

    @GetMapping(path = "/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> openEventStream(
            @RequestHeader(name = "Last-Event-ID", required = false) String lastEventId) {
        Flux<ServerSentEvent<String>> keepaliveFlux = Flux.interval(KEEPALIVE_INTERVAL)
                .map(seq -> ServerSentEvent.<String>builder()
                        .comment("keepalive")
                        .build());

        return Flux.merge(eventSubscriber.subscribeEvents(), keepaliveFlux);
    }
}