package org.cychat.sse.service;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.connection.ReactiveSubscription;
import org.springframework.data.redis.connection.ReactiveSubscription.Message;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import reactor.core.publisher.Flux;

@Service
public class RedisEventSubscriber {

    private static final String DEFAULT_EVENT = "message.created";

    private final ReactiveStringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final String eventsChannel;

    public RedisEventSubscriber(
            ReactiveStringRedisTemplate redisTemplate,
            ObjectMapper objectMapper,
            @Value("${cychat.redis.events-channel:cychat:events}") String eventsChannel) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.eventsChannel = eventsChannel;
    }

    public Flux<ServerSentEvent<String>> subscribeEvents() {
        return redisTemplate
                .listenTo(ChannelTopic.of(eventsChannel))
                .map(Message::getMessage)
                .map(this::toServerSentEvent);
    }

    private ServerSentEvent<String> toServerSentEvent(String payload) {
        String eventType = DEFAULT_EVENT;
        String eventData = payload;

        try {
            JsonNode envelope = objectMapper.readTree(payload);
            if (envelope != null && envelope.isObject()) {
                JsonNode event = envelope.get("event");
                if (event != null && event.isTextual()) {
                    eventType = event.asText();
                }

                JsonNode data = envelope.get("data");
                if (data != null) {
                    eventData = objectMapper.writeValueAsString(data);
                }
            }
        } catch (JacksonException ignored) {
            // Keep the default event type and raw payload for non-JSON messages.
        }

        return ServerSentEvent.<String>builder()
                .id(UUID.randomUUID().toString())
                .event(eventType)
                .data(eventData)
                .build();
    }
}