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
    private static final Duration PRESENCE_TTL = Duration.ofSeconds(60);

    private final ReactiveStringRedisTemplate redisTemplate;

    public PresenceService(ReactiveStringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public Mono<Boolean> markOnline(UUID userId) {
        String key = ONLINE_USER_KEY_PREFIX + userId;
        return redisTemplate.opsForValue().set(key, "1", PRESENCE_TTL);
    }

    public Mono<Long> markOffline(UUID userId) {
        String key = ONLINE_USER_KEY_PREFIX + userId;
        return redisTemplate.delete(key);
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
        // Pour ce commit, on retourne les identifiants en ligne connus dans Redis ;
        // le filtrage par appartenance au serveur pourra être affiné avec le service User/Community.
        return getOnlineUserIds().distinct().collectList();
    }
}