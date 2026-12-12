package org.cychat.messaging.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public class MessageEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(MessageEventPublisher.class);

    private final ObjectProvider<StringRedisTemplate> redisTemplateProvider;
    private final ObjectMapper objectMapper;
    private final String eventsChannel;

    public MessageEventPublisher(
            ObjectProvider<StringRedisTemplate> redisTemplateProvider,
            ObjectMapper objectMapper,
            @Value("${cychat.redis.events-channel:cychat:events}") String eventsChannel) {
        this.redisTemplateProvider = redisTemplateProvider;
        this.objectMapper = objectMapper;
        this.eventsChannel = eventsChannel;
    }

    public void publish(MessageEvent event) {
        if (event.serverId() == null) {
            return;
        }
        StringRedisTemplate redisTemplate = redisTemplateProvider.getIfAvailable();
        if (redisTemplate == null) {
            return;
        }
        try {
            String payload = objectMapper.writeValueAsString(event);
            redisTemplate.convertAndSend(eventsChannel, payload);
        } catch (Exception ex) {
            log.warn("Failed to publish Redis event {} for server {}: {}",
                    event.event(), event.serverId(), ex.getMessage());
        }
    }
}
