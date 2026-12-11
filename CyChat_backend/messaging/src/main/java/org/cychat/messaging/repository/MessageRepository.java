package org.cychat.messaging.repository;

import org.cychat.messaging.model.Message;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MessageRepository extends JpaRepository<Message, UUID> {

        //derniers messages d'un channel
    @Query(value = """
            SELECT m.*
            FROM messages m
            WHERE m.channel_id = :channelId
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<Message> findLatestInChannel(@Param("channelId") UUID channelId, @Param("limit") int limit);

    //messages d'un channel avant un message donné (page suivante)
    @Query(value = """
            SELECT m.*
            FROM messages m
            WHERE m.channel_id = :channelId
              AND (m.created_at, m.id) < (:beforeCreatedAt, :beforeMessageId)
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<Message> findBeforeInChannel(
            @Param("channelId") UUID channelId,
            @Param("beforeCreatedAt") Instant beforeCreatedAt,
            @Param("beforeMessageId") UUID beforeMessageId,
            @Param("limit") int limit
    );

    @Modifying
    @Query(value = """
            INSERT INTO messages (channel_id, author_id, content, idempotency_key)
            VALUES (:channelId, :authorId, :content, :idempotencyKey)
            ON CONFLICT (channel_id, author_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL
            DO NOTHING
            """, nativeQuery = true)
    void insertWithIdempotencyKey(
            @Param("channelId") UUID channelId,
            @Param("authorId") UUID authorId,
            @Param("content") String content,
            @Param("idempotencyKey") String idempotencyKey
    );

    @Query(value = """
            SELECT m.*
            FROM messages m
            WHERE m.channel_id = :channelId
              AND m.author_id = :authorId
              AND m.idempotency_key = :idempotencyKey
            """, nativeQuery = true)
    Optional<Message> findByIdempotencyKey(
            @Param("channelId") UUID channelId,
            @Param("authorId") UUID authorId,
            @Param("idempotencyKey") String idempotencyKey
    );


    //à revoir
    @Transactional(isolation = Isolation.READ_COMMITTED)
    default Optional<Message> storeWithIdempotencyKey(UUID channelId, UUID authorId, String content, String idempotencyKey) {
        insertWithIdempotencyKey(channelId, authorId, content, idempotencyKey);
        // A separate statement can see a concurrent insert that committed while the INSERT was waiting.
        return findByIdempotencyKey(channelId, authorId, idempotencyKey);
    }
}
