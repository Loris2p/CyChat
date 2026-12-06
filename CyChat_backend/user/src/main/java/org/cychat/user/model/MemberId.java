package org.cychat.user.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

@Embeddable
public class MemberId implements Serializable {

    @Column(name = "server_id", nullable = false, updatable = false)
    private UUID serverId;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    protected MemberId() {
        // Requis par JPA
    }

    public MemberId(UUID serverId, UUID userId) {
        this.serverId = serverId;
        this.userId = userId;
    }

    public UUID getServerId() {
        return serverId;
    }

    public UUID getUserId() {
        return userId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof MemberId other)) {
            return false;
        }
        return Objects.equals(serverId, other.serverId)
                && Objects.equals(userId, other.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(serverId, userId);
    }
}
