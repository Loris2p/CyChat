package org.cychat.sse.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import tools.jackson.databind.ObjectMapper;

class PresenceServiceTest {

    private static final UUID USER_ID = UUID.fromString("8be2198d-a5a2-42d4-8a5e-daca0240111a");
    private static final UUID OTHER_USER_ID = UUID.fromString("884b6e0e-e6ba-4df4-9b96-f008de76c6c1");
    private static final UUID SERVER_ID = UUID.fromString("1e8c8c0c-45ec-4c5f-9f4b-947e4cab9e92");
    private static final UUID OTHER_SERVER_ID = UUID.fromString("212eb239-4dd2-4c69-8f1b-05e51b067173");
    private static final String ONLINE_USER_KEY = "cychat:presence:user:" + USER_ID;
    private static final String OTHER_ONLINE_USER_KEY = "cychat:presence:user:" + OTHER_USER_ID;
    private static final String CONNECTION_COUNT_KEY = "cychat:presence:connections:" + USER_ID;
    private static final Duration PRESENCE_TTL = Duration.ofSeconds(60);

    private static final String EVENTS_CHANNEL = "cychat:events";

    private final ReactiveStringRedisTemplate redisTemplate = mock(ReactiveStringRedisTemplate.class);
    private final ReactiveValueOperations<String, String> valueOperations = mock(ReactiveValueOperations.class);
    private final UserCommunityClient userCommunityClient = mock(UserCommunityClient.class);
    private final PresenceService presenceService =
            new PresenceService(redisTemplate, userCommunityClient, new ObjectMapper(), EVENTS_CHANNEL);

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

    @Test
    void returnsOnlyOnlineUsersWhoBelongToTheRequestedServer() {
        when(redisTemplate.keys("cychat:presence:user:*"))
                .thenReturn(Flux.just(ONLINE_USER_KEY, OTHER_ONLINE_USER_KEY));
        when(userCommunityClient.findServerIds(USER_ID)).thenReturn(Mono.just(Set.of(SERVER_ID)));
        when(userCommunityClient.findServerIds(OTHER_USER_ID)).thenReturn(Mono.just(Set.of(OTHER_SERVER_ID)));

        assertEquals(List.of(USER_ID), presenceService.findOnlineUsersForServer(SERVER_ID).block());
    }

    @Test
    void publishesPresenceUpdatedOnFirstConnectionAndLastDisconnection() {
        when(redisTemplate.opsForValue()).thenReturn(valueOperations);
        when(valueOperations.increment(CONNECTION_COUNT_KEY)).thenReturn(Mono.just(1L), Mono.just(2L));
        when(valueOperations.decrement(CONNECTION_COUNT_KEY)).thenReturn(Mono.just(1L), Mono.just(0L));
        when(valueOperations.set(ONLINE_USER_KEY, "1", PRESENCE_TTL)).thenReturn(Mono.just(true));
        when(redisTemplate.expire(CONNECTION_COUNT_KEY, PRESENCE_TTL)).thenReturn(Mono.just(true));
        when(redisTemplate.delete(CONNECTION_COUNT_KEY, ONLINE_USER_KEY)).thenReturn(Mono.just(2L));
        when(userCommunityClient.findServerIds(USER_ID)).thenReturn(Mono.just(Set.of(SERVER_ID)));
        when(redisTemplate.convertAndSend(eq(EVENTS_CHANNEL), anyString())).thenReturn(Mono.just(1L));

        presenceService.openConnection(USER_ID).block();
        presenceService.openConnection(USER_ID).block();
        presenceService.closeConnection(USER_ID).block();
        presenceService.closeConnection(USER_ID).block();

        ArgumentCaptor<String> payloadCaptor = ArgumentCaptor.forClass(String.class);
        verify(redisTemplate, times(2)).convertAndSend(eq(EVENTS_CHANNEL), payloadCaptor.capture());

        List<String> payloads = payloadCaptor.getAllValues();
        assertTrue(payloads.get(0).contains("\"event\":\"presence.updated\""));
        assertTrue(payloads.get(0).contains("\"online\":true"));
        assertTrue(payloads.get(1).contains("\"event\":\"presence.updated\""));
        assertTrue(payloads.get(1).contains("\"online\":false"));
    }
}
