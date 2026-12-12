package org.cychat.messaging.service;

import org.cychat.messaging.client.UserServiceClient;
import org.cychat.messaging.client.UserServiceClient.ChannelAccess;
import org.cychat.messaging.client.UserServiceClient.Role;
import org.cychat.messaging.dto.MessagePage;
import org.cychat.messaging.dto.MessageResponse;
import org.cychat.messaging.event.MessageEvent;
import org.cychat.messaging.event.MessageEventPublisher;
import org.cychat.messaging.model.Message;
import org.cychat.messaging.repository.MessageRepository;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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
    private final MessageEventPublisher eventPublisher;

    public DefaultMessageService(
            MessageRepository messageRepository,
            UserServiceClient userServiceClient,
            MessageEventPublisher eventPublisher) {
        this.messageRepository = messageRepository;
        this.userServiceClient = userServiceClient;
        this.eventPublisher = eventPublisher;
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
    public MessageResponse getMessage(Jwt caller, UUID messageId) {
        UUID userId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        Message message = findMessage(messageId);
        requireChannelAccess(message.getChannelId(), userId);
        return MessageResponse.from(message);
    }

    @Override
    public MessageResponse sendMessage(Jwt caller, UUID channelId, String content, String idempotencyKey) {
        UUID authorId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        ChannelAccess access = requireChannelAccess(channelId, authorId);

        MessageResponse response;
        if (idempotencyKey == null) {
            Message saved = messageRepository.saveAndFlush(new Message(channelId, authorId, content));
            response = MessageResponse.from(saved);
        } else {
            Message saved = messageRepository.storeWithIdempotencyKey(channelId, authorId, content, idempotencyKey)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message was deleted"));
            if (!saved.matchesOriginalContent(content)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key was already used with different content");
            }
            response = MessageResponse.from(saved);
        }
        if (access.serverId() != null) {
            eventPublisher.publish(MessageEvent.created(access.serverId(), response));
        }
        return response;
    }

    @Override
    @Transactional
    public MessageResponse updateMessage(Jwt caller, UUID messageId, String content) {
        UUID userId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        Message message = findMessage(messageId);
        if (!message.getAuthorId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the author may edit a message");
        }
        ChannelAccess access = requireChannelAccess(message.getChannelId(), userId);

        message.replaceContent(content);
        try {
            messageRepository.flush();
        } catch (OptimisticLockingFailureException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found", ex);
        }
        MessageResponse response = MessageResponse.from(message);
        if (access.serverId() != null) {
            eventPublisher.publish(MessageEvent.updated(access.serverId(), response));
        }
        return response;
    }

    @Override
    public void deleteMessage(Jwt caller, UUID messageId) {
        UUID userId = userServiceClient.getCurrentUserId(caller.getTokenValue());
        Message message = findMessage(messageId);
        ChannelAccess access = requireChannelAccess(message.getChannelId(), userId);

        if (!message.getAuthorId().equals(userId) && access.role() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the author or a server admin may delete a message");
        }
        messageRepository.deleteById(messageId);
        if (access.serverId() != null) {
            eventPublisher.publish(MessageEvent.deleted(access.serverId(), message.getChannelId(), messageId));
        }
    }

    private Message findMessage(UUID messageId) {
        return messageRepository.findById(messageId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Message not found"));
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
