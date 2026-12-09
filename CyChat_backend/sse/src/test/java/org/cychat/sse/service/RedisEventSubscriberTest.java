package org.cychat.sse.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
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
    private static final UUID USER_ID = UUID.fromString("8be2198d-a5a2-42d4-8a5e-daca0240111a");
    private static final UUID SERVER_ID = UUID.fromString("1e8c8c0c-45ec-4c5f-9f4b-947e4cab9e92");
    private static final UUID OTHER_SERVER_ID = UUID.fromString("212eb239-4dd2-4c69-8f1b-05e51b067173");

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

    @Test
    void filtersOutEventsFromOtherServers() {
        when(redisTemplate.listenTo(any(ChannelTopic.class))).thenAnswer(invocation -> Flux
                .<ReactiveSubscription.Message<String, String>>just(
                        message(envelope("channel.created", SERVER_ID, "{\"id\":\"c-1\"}")),
                        message(envelope("channel.created", OTHER_SERVER_ID, "{\"id\":\"c-2\"}"))));

        List<ServerSentEvent<String>> events = createSubscriber()
                .subscribeEvents(Set.of(SERVER_ID), USER_ID)
                .collectList()
                .block();

        assertEquals(1, events.size());
        assertEquals("{\"id\":\"c-1\"}", events.get(0).data());
    }

    @Test
    void followsTheUsersMembershipWhenTheyJoinAnotherServer() {
        when(redisTemplate.listenTo(any(ChannelTopic.class))).thenAnswer(invocation -> Flux
                .<ReactiveSubscription.Message<String, String>>just(
                        message(envelope("member.joined", OTHER_SERVER_ID,
                                "{\"serverId\":\"" + OTHER_SERVER_ID + "\",\"userId\":\"" + USER_ID + "\"}")),
                        message(envelope("channel.created", OTHER_SERVER_ID, "{\"id\":\"c-2\"}"))));

        List<ServerSentEvent<String>> events = createSubscriber()
                .subscribeEvents(new HashSet<>(Set.of(SERVER_ID)), USER_ID)
                .collectList()
                .block();

        assertEquals(2, events.size());
        assertEquals("member.joined", events.get(0).event());
        assertEquals("channel.created", events.get(1).event());
    }

    private ServerSentEvent<String> subscribeTo(String payload) {
        ReactiveSubscription.Message<String, String> message = mock(ReactiveSubscription.Message.class);
        when(message.getMessage()).thenReturn(payload);
        when(redisTemplate.listenTo(any(ChannelTopic.class))).thenAnswer(invocation -> Flux.just(message));

        return createSubscriber().subscribeEvents().blockFirst();
    }

    private ReactiveSubscription.Message<String, String> message(String payload) {
        ReactiveSubscription.Message<String, String> message = mock(ReactiveSubscription.Message.class);
        when(message.getMessage()).thenReturn(payload);
        return message;
    }

    private String envelope(String event, UUID serverId, String data) {
        return "{\"event\":\"" + event + "\",\"serverId\":\"" + serverId + "\",\"data\":" + data + "}";
    }

    private RedisEventSubscriber createSubscriber() {
        return new RedisEventSubscriber(redisTemplate, objectMapper, DEFAULT_CHANNEL);
    }
}
