package org.cychat.messaging.event;

import org.cychat.messaging.dto.MessageResponse;

import java.util.Map;
import java.util.Objects;
import java.util.UUID;

public record MessageEvent(String event, UUID serverId, Map<String, Object> data) {

    public MessageEvent {
        Objects.requireNonNull(serverId, "serverId");
        data = Map.copyOf(data);
    }

    public static MessageEvent created(UUID serverId, MessageResponse message) {
        return new MessageEvent("message.created", serverId, Map.of(
                "id", message.id(),
                "channelId", message.channelId(),
                "authorId", message.authorId(),
                "content", message.content(),
                "createdAt", message.createdAt().toString()
        ));
    }

    public static MessageEvent updated(UUID serverId, MessageResponse message) {
        return new MessageEvent("message.updated", serverId, Map.of(
                "id", message.id(),
                "channelId", message.channelId(),
                "authorId", message.authorId(),
                "content", message.content(),
                "createdAt", message.createdAt().toString()
        ));
    }

    public static MessageEvent deleted(UUID serverId, UUID channelId, UUID messageId) {
        return new MessageEvent("message.deleted", serverId, Map.of(
                "id", messageId,
                "channelId", channelId
        ));
    }
}
