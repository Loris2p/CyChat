package org.cychat.sse.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.connection.ReactiveSubscription;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.http.codec.ServerSentEvent;
import tools.jackson.databind.ObjectMapper;
import reactor.core.publisher.Flux;

class RedisEventSubscriberTest {

    private static final String DEFAULT_CHANNEL = "cychat:events";

    private final ReactiveStringRedisTemplate redisTemplate = mock(ReactiveStringRedisTemplate.class);
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void subscribesToTheDefaultEventsChannel() {
        when(redisTemplate.listenTo(any(ChannelTopic.class))).thenReturn(Flux.empty());

        createSubscriber().subscribeEvents().blockLast();

        ArgumentCaptor<ChannelTopic> topicCaptor = ArgumentCaptor.forClass(ChannelTopic.class);
        verify(redisTemplate).listenTo(topicCaptor.capture());
        assertEquals(DEFAULT_CHANNEL, topicCaptor.getValue().getTopic());
    }

    @Test
    void extractsEventTypeAndSerializedDataFromJsonEnvelope() {
        ServerSentEvent<String> event = subscribeTo(
                "{\"event\":\"channel.created\",\"serverId\":\"s-1\",\"data\":{\"id\":\"c-1\"}}");

        assertEquals("channel.created", event.event());
        assertEquals("{\"id\":\"c-1\"}", event.data());
    }

    @Test
    void fallsBackToDefaultEventAndRawPayloadForNonJsonMessage() {
        String payload = "not-json";

        ServerSentEvent<String> event = subscribeTo(payload);

        assertEquals("message.created", event.event());
        assertEquals(payload, event.data());
    }

    private ServerSentEvent<String> subscribeTo(String payload) {
        ReactiveSubscription.Message<String, String> message = mock(ReactiveSubscription.Message.class);
        when(message.getMessage()).thenReturn(payload);
        when(redisTemplate.listenTo(any(ChannelTopic.class))).thenAnswer(invocation -> Flux.just(message));

        return createSubscriber().subscribeEvents().blockFirst();
    }

    private RedisEventSubscriber createSubscriber() {
        return new RedisEventSubscriber(redisTemplate, objectMapper, DEFAULT_CHANNEL);
    }
}
