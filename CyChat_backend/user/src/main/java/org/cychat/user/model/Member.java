package org.cychat.user.model;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "members")
public class Member {

    @EmbeddedId
    private MemberId id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("serverId")
    @JoinColumn(name = "server_id", nullable = false, updatable = false)
    private Server server;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("userId")
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Role role;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    protected Member() {
        // Requis par JPA
    }

    public Member(Server server, User user, Role role) {
        this.id = new MemberId(server.getId(), user.getId());
        this.server = server;
        this.user = user;
        this.role = role;
        this.joinedAt = Instant.now();
    }

    public MemberId getId() {
        return id;
    }

    public Server getServer() {
        return server;
    }

    public User getUser() {
        return user;
    }

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }
}
