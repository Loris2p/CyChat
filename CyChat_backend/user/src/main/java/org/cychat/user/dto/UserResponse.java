package org.cychat.user.dto;

import org.cychat.user.model.User;

import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String pseudo,
        String avatarUrl,
        Instant createdAt
) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getPseudo(),
                user.getAvatarUrl(),
                user.getCreatedAt()
        );
    }
}
