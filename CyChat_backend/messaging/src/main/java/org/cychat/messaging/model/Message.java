package org.cychat.messaging.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Generated;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "messages")
public class Message {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "channel_id", nullable = false, updatable = false)
    private UUID channelId;

    @Column(name = "author_id", nullable = false, updatable = false)
    private UUID authorId;

    @Column(nullable = false, length = 2000)
    private String content;

    @Column(name = "idempotency_key", insertable = false, updatable = false, length = 64)
    private String idempotencyKey;

    @Column(name = "idempotency_content_hash")
    private byte[] idempotencyContentHash;

    @Generated
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    protected Message() {
    }

    public Message(UUID channelId, UUID authorId, String content) {
        this.channelId = channelId;
        this.authorId = authorId;
        this.content = content;
    }

    public UUID getId() {
        return id;
    }

    public UUID getChannelId() {
        return channelId;
    }

    public UUID getAuthorId() {
        return authorId;
    }

    public String getContent() {
        return content;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void replaceContent(String newContent) {
        if (content.equals(newContent)) {
            return;
        }
        if (idempotencyKey != null && idempotencyContentHash == null) {
            idempotencyContentHash = hashContent(content);
        }
        content = newContent;
    }

    public boolean matchesOriginalContent(String originalContent) {
        if (idempotencyContentHash == null) {
            return content.equals(originalContent);
        }
        return MessageDigest.isEqual(idempotencyContentHash, hashContent(originalContent));
    }

    private static byte[] hashContent(String value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }
}
