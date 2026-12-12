package org.cychat.sse.service;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
public class PresenceService {

    private static final Logger log = LoggerFactory.getLogger(PresenceService.class);
    private static final String ONLINE_USER_KEY_PREFIX = "cychat:presence:user:";
    private static final String CONNECTION_COUNT_KEY_PREFIX = "cychat:presence:connections:";
    private static final Duration PRESENCE_TTL = Duration.ofSeconds(60);

    private final ReactiveStringRedisTemplate redisTemplate;
    private final UserCommunityClient userCommunityClient;
    private final ObjectMapper objectMapper;
    private final String eventsChannel;

    public PresenceService(
            ReactiveStringRedisTemplate redisTemplate,
            UserCommunityClient userCommunityClient,
            ObjectMapper objectMapper,
            @Value("${cychat.redis.events-channel:cychat:events}") String eventsChannel) {
        this.redisTemplate = redisTemplate;
        this.userCommunityClient = userCommunityClient;
        this.objectMapper = objectMapper;
        this.eventsChannel = eventsChannel;
    }

    public Mono<Long> openConnection(UUID userId) {
        String connectionCountKey = connectionCountKey(userId);
        return redisTemplate.opsForValue().increment(connectionCountKey)
                .flatMap(count -> redisTemplate.expire(connectionCountKey, PRESENCE_TTL)
                        .then(markOnline(userId))
                        .then(count == 1L ? publishPresenceUpdate(userId, true) : Mono.empty())
                        .thenReturn(count));
    }

    public Mono<Boolean> refreshConnection(UUID userId) {
        return redisTemplate.expire(connectionCountKey(userId), PRESENCE_TTL)
                .flatMap(hasConnections -> hasConnections ? markOnline(userId) : Mono.just(false));
    }

    public Mono<Long> closeConnection(UUID userId) {
        String connectionCountKey = connectionCountKey(userId);
        return redisTemplate.opsForValue().decrement(connectionCountKey)
                .flatMap(remainingConnections -> {
                    if (remainingConnections > 0) {
                        return redisTemplate.expire(connectionCountKey, PRESENCE_TTL)
                                .thenReturn(0L);
                    }
                    return redisTemplate.delete(connectionCountKey, onlineUserKey(userId))
                            .flatMap(deleted -> publishPresenceUpdate(userId, false).thenReturn(deleted));
                });
    }

    public Flux<UUID> getOnlineUserIds() {
        return redisTemplate.keys(ONLINE_USER_KEY_PREFIX + "*")
                .map(key -> key.replace(ONLINE_USER_KEY_PREFIX, ""))
                .flatMap(rawId -> {
                    try {
                        return Mono.just(UUID.fromString(rawId));
                    } catch (IllegalArgumentException ex) {
                        return Mono.empty();
                    }
                });
    }

    public Mono<List<UUID>> findOnlineUsersForServer(UUID serverId) {
        return getOnlineUserIds()
                .distinct()
                .flatMap(userId -> userCommunityClient.findServerIds(userId)
                        .filter(serverIds -> serverIds.contains(serverId))
                        .map(serverIds -> userId))
                .collectList();
    }

    private Mono<Void> publishPresenceUpdate(UUID userId, boolean online) {
        Mono<Set<UUID>> serverIdsMono = userCommunityClient.findServerIds(userId);
        if (serverIdsMono == null) {
            return Mono.empty();
        }
        return serverIdsMono
                .flatMapMany(Flux::fromIterable)
                .flatMap(serverId -> sendPresenceEvent(serverId, userId, online))
                .onErrorResume(error -> {
                    log.warn("Failed to publish presence update for user {}", userId, error);
                    return Mono.empty();
                })
                .then();
    }

    private Mono<Long> sendPresenceEvent(UUID serverId, UUID userId, boolean online) {
        try {
            String payload = objectMapper.writeValueAsString(
                    new PresenceEvent("presence.updated", serverId, new PresenceData(userId, online)));
            Mono<Long> sendMono = redisTemplate.convertAndSend(eventsChannel, payload);
            return sendMono != null ? sendMono : Mono.empty();
        } catch (JacksonException ex) {
            return Mono.error(ex);
        }
    }

    private Mono<Boolean> markOnline(UUID userId) {
        return redisTemplate.opsForValue().set(onlineUserKey(userId), "1", PRESENCE_TTL);
    }

    private String onlineUserKey(UUID userId) {
        return ONLINE_USER_KEY_PREFIX + userId;
    }

    private String connectionCountKey(UUID userId) {
        return CONNECTION_COUNT_KEY_PREFIX + userId;
    }

    private record PresenceEvent(String event, UUID serverId, PresenceData data) {}

    private record PresenceData(UUID userId, boolean online) {}
}