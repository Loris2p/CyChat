package org.cychat.user.dto;

import org.cychat.user.model.Role;
import org.cychat.user.model.Server;

import java.time.Instant;
import java.util.UUID;

public record ServerResponse(
        UUID id,
        String name,
        Role myRole,
        Instant createdAt
) {
    public static ServerResponse from(Server server, Role myRole) {
        return new ServerResponse(
                server.getId(),
                server.getName(),
                myRole,
                server.getCreatedAt()
        );
    }
}
