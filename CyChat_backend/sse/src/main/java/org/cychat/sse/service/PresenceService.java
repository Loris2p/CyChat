package org.cychat.sse.service;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Service
public class PresenceService {

    private static final String ONLINE_USER_KEY_PREFIX = "cychat:presence:user:";
    private static final String CONNECTION_COUNT_KEY_PREFIX = "cychat:presence:connections:";
    private static final Duration PRESENCE_TTL = Duration.ofSeconds(60);

    private final ReactiveStringRedisTemplate redisTemplate;
    private final UserCommunityClient userCommunityClient;

    public PresenceService(
            ReactiveStringRedisTemplate redisTemplate,
            UserCommunityClient userCommunityClient) {
        this.redisTemplate = redisTemplate;
        this.userCommunityClient = userCommunityClient;
    }

    public Mono<Long> openConnection(UUID userId) {
        String connectionCountKey = connectionCountKey(userId);
        return redisTemplate.opsForValue().increment(connectionCountKey)
                .flatMap(count -> redisTemplate.expire(connectionCountKey, PRESENCE_TTL)
                        .then(markOnline(userId))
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
                    return redisTemplate.delete(connectionCountKey, onlineUserKey(userId));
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

    private Mono<Boolean> markOnline(UUID userId) {
        return redisTemplate.opsForValue().set(onlineUserKey(userId), "1", PRESENCE_TTL);
    }

    private String onlineUserKey(UUID userId) {
        return ONLINE_USER_KEY_PREFIX + userId;
    }

    private String connectionCountKey(UUID userId) {
        return CONNECTION_COUNT_KEY_PREFIX + userId;
    }
}