package org.cychat.sse.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import reactor.core.publisher.Mono;

class PresenceServiceTest {

    private static final UUID USER_ID = UUID.fromString("8be2198d-a5a2-42d4-8a5e-daca0240111a");
    private static final String PRESENCE_KEY = "cychat:presence:user:" + USER_ID;

    private final ReactiveStringRedisTemplate redisTemplate = mock(ReactiveStringRedisTemplate.class);
    private final PresenceService presenceService = new PresenceService(redisTemplate);

    @Test
    void deletesTheUserPresenceKeyWhenMarkingOffline() {
        when(redisTemplate.delete(PRESENCE_KEY)).thenReturn(Mono.just(1L));

        assertEquals(1L, presenceService.markOffline(USER_ID).block());

        verify(redisTemplate).delete(PRESENCE_KEY);
    }
}
