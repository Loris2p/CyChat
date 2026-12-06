package org.cychat.user.dto;

import org.cychat.user.model.Channel;

import java.time.Instant;
import java.util.UUID;

public record ChannelResponse(
        UUID id,
        UUID serverId,
        String name,
        Instant createdAt
) {
    public static ChannelResponse from(Channel channel) {
        return new ChannelResponse(
                channel.getId(),
                channel.getServer().getId(),
                channel.getName(),
                channel.getCreatedAt()
        );
    }
}
