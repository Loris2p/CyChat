package org.cychat.messaging.dto;

import java.time.Instant;
import java.util.UUID;

import org.cychat.messaging.model.Message;

public record MessageResponse(
    UUID id,
    UUID channelId,
    UUID authorId,
    String content,
    Instant createdAt
) {
    public static MessageResponse from(Message message){
        return new MessageResponse(
            message.getId(),
            message.getChannelId(),
            message.getAuthorId(),
            message.getContent(),
            message.getCreatedAt()
        ); 
    }
}

