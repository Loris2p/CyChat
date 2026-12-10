package org.cychat.messaging.service;

import org.cychat.messaging.client.UserServiceClient;
import org.cychat.messaging.client.UserServiceClient.ChannelAccess;
import org.cychat.messaging.client.UserServiceClient.Role;
import org.cychat.messaging.dto.MessagePage;
import org.cychat.messaging.dto.MessageResponse;
import org.cychat.messaging.model.Message;
import org.cychat.messaging.repository.MessageRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Service
public class DefaultMessageService implements MessageService {

    private final MessageRepository messageRepository;
    private final UserServiceClient userServiceClient;

    public DefaultMessageService(MessageRepository messageRepository, UserServiceClient userServiceClient) {
        this.messageRepository = messageRepository;
        this.userServiceClient = userServiceClient;
    }

    @Override
    public MessagePage listMessages(Jwt caller, UUID channelId, String before, int limit) {
        if (limit < 1 || limit > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Limit must be between 1 and 100");
        }
        UUID userId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        requireChannelAccess(channelId, userId);

        int fetchLimit = limit + 1;
        List<Message> messages;
        if (before == null) {
            messages = messageRepository.findLatestInChannel(channelId, fetchLimit);
        } else {
            Cursor cursor = Cursor.decode(before);
            messages = messageRepository.findBeforeInChannel(channelId, cursor.createdAt(), cursor.messageId(), fetchLimit);
        }

        List<MessageResponse> items = messages.stream().limit(limit).map(MessageResponse::from).toList();

        //Mise à jour du curseur pour la pagination
        String nextCursor = null;
        if (messages.size() > limit) {
            Message lastMessage = messages.get(limit - 1);
            nextCursor = new Cursor(lastMessage.getCreatedAt(), lastMessage.getId()).encode();
        }
        return new MessagePage(items, nextCursor);
    }

    @Override
    public MessageResponse sendMessage(Jwt caller, UUID channelId, String content, String idempotencyKey) {
        UUID authorId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        requireChannelAccess(channelId, authorId);

        //TODO: Implement idempotency key handling
        if (idempotencyKey != null) {
            throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "Idempotency-Key is not supported yet");
        }

        //saveEnFlush : execution immédiate de la requete SQL pour recuperer l'id du message créé
        Message saved = messageRepository.saveAndFlush(new Message(channelId, authorId, content));
        return MessageResponse.from(saved);
    }

    @Override
    public void deleteMessage(Jwt caller, UUID messageId) {
        UUID userId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found"));

        if (!message.getAuthorId().equals(userId)) {
            ChannelAccess access = requireChannelAccess(message.getChannelId(), userId);
            if (access.role() != Role.ADMIN) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the author or a server admin may delete a message");
            }
        }
        messageRepository.deleteById(messageId);
    }

    private ChannelAccess requireChannelAccess(UUID channelId, UUID userId) {
        ChannelAccess access = userServiceClient.checkChannelAccess(channelId, userId);
        if (!access.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Channel access denied");
        }
        return access;
    }

    private record Cursor(Instant createdAt, UUID messageId) {

        private String encode() {
            String value = createdAt + "|" + messageId;
            return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
        }

        private static Cursor decode(String cursor) {
            try {
                String value = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
                String[] parts = value.split("\\|", -1);
                if (parts.length == 2) {
                    return new Cursor(Instant.parse(parts[0]), UUID.fromString(parts[1]));
                }
            } catch (IllegalArgumentException | DateTimeParseException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid message cursor", ex);
            }
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid message cursor");
        }
    }
}
