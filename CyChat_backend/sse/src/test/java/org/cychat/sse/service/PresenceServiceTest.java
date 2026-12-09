package org.cychat.sse.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import reactor.core.publisher.Mono;

class PresenceServiceTest {

    private static final UUID USER_ID = UUID.fromString("8be2198d-a5a2-42d4-8a5e-daca0240111a");
    private static final String ONLINE_USER_KEY = "cychat:presence:user:" + USER_ID;
    private static final String CONNECTION_COUNT_KEY = "cychat:presence:connections:" + USER_ID;
    private static final Duration PRESENCE_TTL = Duration.ofSeconds(60);

    private final ReactiveStringRedisTemplate redisTemplate = mock(ReactiveStringRedisTemplate.class);
    private final ReactiveValueOperations<String, String> valueOperations = mock(ReactiveValueOperations.class);
    private final PresenceService presenceService = new PresenceService(redisTemplate);

    @Test
    void deletesPresenceOnlyWhenTheLastConnectionCloses() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.increment(CONNECTION_COUNT_KEY)).thenReturn(Mono.just(1L), Mono.just(2L));
        when(valueOperations.decrement(CONNECTION_COUNT_KEY)).thenReturn(Mono.just(1L), Mono.just(0L));
        when(valueOperations.set(ONLINE_USER_KEY, "1", PRESENCE_TTL)).thenReturn(Mono.just(true));
        when(redisTemplate.expire(CONNECTION_COUNT_KEY, PRESENCE_TTL)).thenReturn(Mono.just(true));
        when(redisTemplate.delete(CONNECTION_COUNT_KEY, ONLINE_USER_KEY)).thenReturn(Mono.just(2L));

        presenceService.openConnection(USER_ID).block();
        presenceService.openConnection(USER_ID).block();

        assertEquals(0L, presenceService.closeConnection(USER_ID).block());
        verify(redisTemplate, never()).delete(CONNECTION_COUNT_KEY, ONLINE_USER_KEY);

        assertEquals(2L, presenceService.closeConnection(USER_ID).block());
        verify(redisTemplate).delete(CONNECTION_COUNT_KEY, ONLINE_USER_KEY);
    }
}
