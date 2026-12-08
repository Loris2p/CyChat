package org.cychat.sse.service;

import java.util.UUID;
import org.springframework.data.redis.connection.ReactiveSubscription.Message;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;

@Service
public class RedisEventSubscriber {

    private static final String DEFAULT_CHANNEL = "cychat.events";

    private final ReactiveStringRedisTemplate redisTemplate;

    public RedisEventSubscriber(ReactiveStringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public Flux<ServerSentEvent<String>> subscribeEvents() {
        return redisTemplate
                .listenTo(ChannelTopic.of(DEFAULT_CHANNEL))
                .map(Message::getMessage)
                .map(payload -> ServerSentEvent.<String>builder()
                        .id(UUID.randomUUID().toString())
                        .event("message.created")
                        .data(payload)
                        .build());
    }
}