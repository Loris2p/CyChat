package org.cychat.sse.service;

import java.util.UUID;
import java.util.Set;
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
        return messages().map(payload -> parseEvent(payload).toServerSentEvent());
    }

    public Flux<ServerSentEvent<String>> subscribeEvents(Set<UUID> serverIds, UUID userId) {
        return messages()
                .map(this::parseEvent)
                .filter(event -> belongsToUserServers(event, serverIds, userId))
                .map(ParsedEvent::toServerSentEvent);
    }

    private Flux<String> messages() {
        return redisTemplate
                .listenTo(ChannelTopic.of(eventsChannel))
                .map(Message::getMessage);
    }

    private boolean belongsToUserServers(ParsedEvent event, Set<UUID> serverIds, UUID userId) {
        if (event.serverId() == null) {
            return false;
        }

        if (event.eventType().equals("member.joined") && userId.equals(event.targetUserId())) {
            serverIds.add(event.serverId());
            return true;
        }
        if (event.eventType().equals("member.left") && userId.equals(event.targetUserId())) {
            serverIds.remove(event.serverId());
            return true;
        }
        return serverIds.contains(event.serverId());
    }

    private ParsedEvent parseEvent(String payload) {
        String eventType = DEFAULT_EVENT;
        String eventData = payload;
        UUID serverId = null;
        UUID targetUserId = null;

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
                    targetUserId = readUuid(data.get("userId"));
                }
                serverId = readUuid(envelope.get("serverId"));
            }
        } catch (JacksonException ignored) {
            // Keep the default event type and raw payload for non-JSON messages.
        }

        return new ParsedEvent(eventType, eventData, serverId, targetUserId);
    }

    private UUID readUuid(JsonNode value) {
        if (value == null || !value.isTextual()) {
            return null;
        }
        try {
            return UUID.fromString(value.asText());
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private record ParsedEvent(String eventType, String data, UUID serverId, UUID targetUserId) {

        private ServerSentEvent<String> toServerSentEvent() {
            return ServerSentEvent.<String>builder()
                    .id(UUID.randomUUID().toString())
                    .event(eventType)
                    .data(data)
                    .build();
        }
    }
}