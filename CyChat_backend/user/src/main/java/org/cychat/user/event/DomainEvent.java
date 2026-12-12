package org.cychat.user.event;

import java.util.Map;
import java.util.UUID;

public record DomainEvent(
        String event,
        UUID serverId,
        Map<String, Object> data
) {
    public static DomainEvent channelCreated(UUID channelId, UUID serverId, String name) {
        return new DomainEvent("channel.created", serverId, Map.of(
                "id", channelId,
                "serverId", serverId,
                "name", name
        ));
    }

    public static DomainEvent channelUpdated(UUID channelId, UUID serverId, String name) {
        return new DomainEvent("channel.updated", serverId, Map.of(
                "id", channelId,
                "serverId", serverId,
                "name", name
        ));
    }

    public static DomainEvent channelDeleted(UUID channelId, UUID serverId) {
        return new DomainEvent("channel.deleted", serverId, Map.of(
                "id", channelId,
                "serverId", serverId
        ));
    }

    public static DomainEvent memberJoined(UUID serverId, UUID userId) {
        return new DomainEvent("member.joined", serverId, Map.of(
                "serverId", serverId,
                "userId", userId
        ));
    }

    public static DomainEvent memberLeft(UUID serverId, UUID userId) {
        return new DomainEvent("member.left", serverId, Map.of(
                "serverId", serverId,
                "userId", userId
        ));
    }
    public static DomainEvent memberRoleChanged(UUID serverId, UUID userId, String role) {
        return new DomainEvent("member.role_changed", serverId, Map.of(
                "serverId", serverId,
                "userId", userId,
                "role", role
        ));
    }
}
