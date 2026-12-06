package org.cychat.user.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.ObjectMapper;

@Component
public class RedisEventPublisher {

    public static final String EVENTS_CHANNEL = "cychat:events";

    private static final Logger log = LoggerFactory.getLogger(RedisEventPublisher.class);

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    public RedisEventPublisher(StringRedisTemplate redisTemplate, ObjectMapper objectMapper) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onDomainEvent(DomainEvent event) {
        try {
            String payload = objectMapper.writeValueAsString(event);
            redisTemplate.convertAndSend(EVENTS_CHANNEL, payload);
        } catch (Exception ex) {
            log.warn("Failed to publish Redis event {} for server {}: {}",
                    event.event(), event.serverId(), ex.getMessage());
        }
    }
}
