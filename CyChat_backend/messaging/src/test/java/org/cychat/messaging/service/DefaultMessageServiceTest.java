package org.cychat.messaging.service;

import org.cychat.messaging.client.UserServiceClient;
import org.cychat.messaging.client.UserServiceClient.ChannelAccess;
import org.cychat.messaging.client.UserServiceClient.Role;
import org.cychat.messaging.dto.MessageResponse;
import org.cychat.messaging.event.MessageEvent;
import org.cychat.messaging.event.MessageEventPublisher;
import org.cychat.messaging.model.Message;
import org.cychat.messaging.repository.MessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DefaultMessageServiceTest {

    @Mock
    private MessageRepository repository;

    @Mock
    private UserServiceClient users;

    @Mock
    private MessageEventPublisher eventPublisher;

    @InjectMocks
    private DefaultMessageService service;

    private final UUID channelId = UUID.randomUUID();
    private final UUID callerId = UUID.randomUUID();
    private final UUID messageId = UUID.randomUUID();
    private final Jwt caller = Jwt.withTokenValue("test-token").header("alg", "RS256").subject("firebase-user").build();

    @BeforeEach
    void identifyCaller() {
        when(users.getCurrentUserId(caller.getTokenValue())).thenReturn(callerId);
    }

    @Test
    void sendingWithoutAccessDoesNotWriteToTheRepository() {
        when(users.checkChannelAccess(channelId, callerId)).thenReturn(new ChannelAccess(false, null));

        assertThatThrownBy(() -> service.sendMessage(caller, channelId, "Bonjour", null))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verifyNoInteractions(repository);
    }

    @Test
    void sendingUsesTheInternalUserIdAsAuthor() {
        grantAccess(Role.MEMBER);
        when(repository.saveAndFlush(any(Message.class))).thenAnswer(invocation -> {
            Message message = invocation.getArgument(0);
            ReflectionTestUtils.setField(message, "id", messageId);
            ReflectionTestUtils.setField(message, "createdAt", Instant.EPOCH);
            return message;
        });

        assertThat(service.sendMessage(caller, channelId, "Bonjour", null))
                .isEqualTo(new MessageResponse(messageId, channelId, callerId, "Bonjour", Instant.EPOCH));
    }

    @Test
    void retryWithTheSameKeyReturnsTheStoredMessage() {
        grantAccess(Role.MEMBER);
        Message stored = storedMessage(messageId, callerId, "Bonjour");
        when(repository.storeWithIdempotencyKey(channelId, callerId, "Bonjour", "retry-1"))
                .thenReturn(Optional.of(stored));

        assertThat(service.sendMessage(caller, channelId, "Bonjour", "retry-1"))
                .isEqualTo(MessageResponse.from(stored));
        verify(repository, never()).saveAndFlush(any(Message.class));
    }

    @Test
    void reuseOfAKeyWithDifferentContentIsRejected() {
        grantAccess(Role.MEMBER);
        when(repository.storeWithIdempotencyKey(channelId, callerId, "Autre texte", "retry-1"))
                .thenReturn(Optional.of(storedMessage(messageId, callerId, "Bonjour")));

        assertThatThrownBy(() -> service.sendMessage(caller, channelId, "Autre texte", "retry-1"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    void authorCanReplaceContentAndReplayTheOriginalPost() {
        grantAccess(Role.MEMBER);
        Message stored = storedMessage(messageId, callerId, "Bonjour");
        ReflectionTestUtils.setField(stored, "idempotencyKey", "retry-1");
        when(repository.findById(messageId)).thenReturn(Optional.of(stored));
        when(repository.storeWithIdempotencyKey(channelId, callerId, "Bonjour", "retry-1"))
                .thenReturn(Optional.of(stored));
        when(repository.storeWithIdempotencyKey(channelId, callerId, "Bonjour corrigé", "retry-1"))
                .thenReturn(Optional.of(stored));

        var updated = service.updateMessage(caller, messageId, "Bonjour corrigé");

        assertThat(updated).isEqualTo(new MessageResponse(messageId, channelId, callerId, "Bonjour corrigé", Instant.EPOCH));
        assertThat(service.sendMessage(caller, channelId, "Bonjour", "retry-1")).isEqualTo(updated);
        assertThatThrownBy(() -> service.sendMessage(caller, channelId, "Bonjour corrigé", "retry-1"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        verify(repository).flush();
    }

    @Test
    void callerCannotEditAnotherAuthorsMessage() {
        var message = storedMessage(messageId, UUID.randomUUID(), "Bonjour");
        when(repository.findById(messageId)).thenReturn(Optional.of(message));

        assertThatThrownBy(() -> service.updateMessage(caller, messageId, "Texte modifié"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThat(message.getContent()).isEqualTo("Bonjour");
        verify(repository, never()).flush();
    }

    @Test
    void authorWithoutChannelAccessCannotEditTheMessage() {
        when(users.checkChannelAccess(channelId, callerId)).thenReturn(new ChannelAccess(false, null));
        var message = storedMessage(messageId, callerId, "Bonjour");
        when(repository.findById(messageId)).thenReturn(Optional.of(message));

        assertThatThrownBy(() -> service.updateMessage(caller, messageId, "Texte modifié"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThat(message.getContent()).isEqualTo("Bonjour");
        verify(repository, never()).flush();
    }

    @Test
    void historyCursorUsesTheLastReturnedMessageEvenWhenTimestampsAreEqual() {
        grantAccess(Role.MEMBER);
        Message newer = storedMessage(messageId, callerId, "Plus récent");
        Message older = storedMessage(UUID.randomUUID(), callerId, "Plus ancien");
        when(repository.findLatestInChannel(channelId, 2)).thenReturn(List.of(newer, older));
        when(repository.findBeforeInChannel(channelId, newer.getCreatedAt(), newer.getId(), 2))
                .thenReturn(List.of(older));

        var firstPage = service.listMessages(caller, channelId, null, 1);
        assertThat(firstPage.items()).containsExactly(MessageResponse.from(newer));
        assertThat(firstPage.nextCursor()).isNotBlank();

        var secondPage = service.listMessages(caller, channelId, firstPage.nextCursor(), 1);
        assertThat(secondPage.items()).containsExactly(MessageResponse.from(older));
        assertThat(secondPage.nextCursor()).isNull();
    }

    @Test
    void memberCanReadAnotherAuthorsMessageById() {
        grantAccess(Role.MEMBER);
        var message = storedMessage(messageId, UUID.randomUUID(), "Bonjour");
        when(repository.findById(messageId)).thenReturn(Optional.of(message));

        assertThat(service.getMessage(caller, messageId)).isEqualTo(MessageResponse.from(message));
    }

    @Test
    void readingAMissingMessageReturnsNotFound() {
        when(repository.findById(messageId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getMessage(caller, messageId))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        verify(users, never()).checkChannelAccess(any(), any());
    }

    @Test
    void readingAMessageWithoutChannelAccessReturnsForbidden() {
        when(repository.findById(messageId)).thenReturn(Optional.of(storedMessage(messageId, UUID.randomUUID(), "Bonjour")));
        when(users.checkChannelAccess(channelId, callerId)).thenReturn(new ChannelAccess(false, null));

        assertThatThrownBy(() -> service.getMessage(caller, messageId))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void memberCannotDeleteAnotherAuthorsMessage() {
        grantAccess(Role.MEMBER);
        when(repository.findById(messageId)).thenReturn(Optional.of(storedMessage(messageId, UUID.randomUUID(), "Bonjour")));

        assertThatThrownBy(() -> service.deleteMessage(caller, messageId))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(repository, never()).deleteById(messageId);
    }

    private void grantAccess(Role role) {
        when(users.checkChannelAccess(channelId, callerId))
                .thenReturn(new ChannelAccess(true, role, UUID.randomUUID()));
    }

    private Message storedMessage(UUID id, UUID authorId, String content) {
        var message = new Message(channelId, authorId, content);
        ReflectionTestUtils.setField(message, "id", id);
        ReflectionTestUtils.setField(message, "createdAt", Instant.EPOCH);
        return message;
    }
}
