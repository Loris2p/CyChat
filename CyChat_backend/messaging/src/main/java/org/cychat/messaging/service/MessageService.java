package org.cychat.messaging.service;

import org.cychat.messaging.dto.MessagePage;
import org.cychat.messaging.dto.MessageResponse;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.UUID;

public interface MessageService {

    MessagePage listMessages(Jwt caller, UUID channelId, String before, int limit);

    MessageResponse getMessage(Jwt caller, UUID messageId);

    MessageResponse sendMessage(Jwt caller, UUID channelId, String content, String idempotencyKey);

    MessageResponse updateMessage(Jwt caller, UUID messageId, String content);

    void deleteMessage(Jwt caller, UUID messageId);
}
