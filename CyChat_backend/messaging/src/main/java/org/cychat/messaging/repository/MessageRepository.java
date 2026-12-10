package org.cychat.messaging.repository;

import org.cychat.messaging.model.Message;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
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
}
