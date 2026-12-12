package org.cychat.messaging.event;

import org.cychat.messaging.dto.MessageResponse;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class MessageEventTest {

    private final JsonMapper jsonMapper = JsonMapper.builder().build();
    private final UUID serverId = UUID.randomUUID();
    private final UUID channelId = UUID.randomUUID();
    private final UUID messageId = UUID.randomUUID();

    @Test
    void createdEventMatchesTheRealtimeContract() {
        var message = new MessageResponse(messageId, channelId, UUID.randomUUID(), "Bonjour", Instant.EPOCH);
        var json = jsonMapper.valueToTree(MessageEvent.created(serverId, message));

        assertThat(json.get("event").asString()).isEqualTo("message.created");
        assertThat(json.get("serverId").asString()).isEqualTo(serverId.toString());
        var data = json.get("data");
        assertThat(data.size()).isEqualTo(5);
        assertThat(data.get("id").asString()).isEqualTo(messageId.toString());
        assertThat(data.get("channelId").asString()).isEqualTo(channelId.toString());
        assertThat(data.get("authorId").asString()).isEqualTo(message.authorId().toString());
        assertThat(data.get("content").asString()).isEqualTo("Bonjour");
        assertThat(data.get("createdAt").asString()).isEqualTo("1970-01-01T00:00:00Z");
    }

    @Test
    void updatedEventMatchesTheRealtimeContract() {
        var message = new MessageResponse(messageId, channelId, UUID.randomUUID(), "Modifié", Instant.EPOCH);
        var json = jsonMapper.valueToTree(MessageEvent.updated(serverId, message));

        assertThat(json.get("event").asString()).isEqualTo("message.updated");
        assertThat(json.get("serverId").asString()).isEqualTo(serverId.toString());
        assertThat(json.get("data").get("content").asString()).isEqualTo("Modifié");
    }

    @Test
    void deletedEventContainsTheMessageAndChannelIds() {
        var json = jsonMapper.valueToTree(MessageEvent.deleted(serverId, channelId, messageId));

        assertThat(json.get("event").asString()).isEqualTo("message.deleted");
        assertThat(json.get("serverId").asString()).isEqualTo(serverId.toString());
        var data = json.get("data");
        assertThat(data.size()).isEqualTo(2);
        assertThat(data.get("id").asString()).isEqualTo(messageId.toString());
        assertThat(data.get("channelId").asString()).isEqualTo(channelId.toString());
    }
}
